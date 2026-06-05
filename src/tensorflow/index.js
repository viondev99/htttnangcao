import * as tf from '@tensorflow/tfjs'

/**
 * Binary Segmentation using TensorFlow.js
 * Adapted from: segmentation_models.pytorch binary segmentation example
 * Task: classify each pixel as pet (1) or background (0)
 */

// ============================================================
// MODEL ARCHITECTURE - Simple U-Net for Binary Segmentation
// ============================================================

/**
 * Create a simple U-Net model for binary segmentation
 * @param {number} inputHeight - Input image height (must be divisible by 32)
 * @param {number} inputWidth - Input image width (must be divisible by 32)
 * @param {number} inChannels - Number of input channels (default: 3 for RGB)
 * @returns {tf.LayersModel} U-Net model
 */
export function createSegmentationModel(inputHeight = 128, inputWidth = 128, inChannels = 3) {
  if (inputHeight % 32 !== 0 || inputWidth % 32 !== 0) {
    throw new Error('Input dimensions must be divisible by 32')
  }

  const input = tf.input({ shape: [inputHeight, inputWidth, inChannels] })

  // Encoder (Downsampling path)
  const enc1 = encoderBlock(input, 64)
  const pool1 = tf.layers.maxPooling2d({ poolSize: 2 }).apply(enc1)

  const enc2 = encoderBlock(pool1, 128)
  const pool2 = tf.layers.maxPooling2d({ poolSize: 2 }).apply(enc2)

  const enc3 = encoderBlock(pool2, 256)
  const pool3 = tf.layers.maxPooling2d({ poolSize: 2 }).apply(enc3)

  const enc4 = encoderBlock(pool3, 512)
  const pool4 = tf.layers.maxPooling2d({ poolSize: 2 }).apply(enc4)

  // Bottleneck
  const bottleneck = encoderBlock(pool4, 1024)

  // Decoder (Upsampling path)
  const up4 = decoderBlock(bottleneck, enc4, 512)
  const up3 = decoderBlock(up4, enc3, 256)
  const up2 = decoderBlock(up3, enc2, 128)
  const up1 = decoderBlock(up2, enc1, 64)

  // Output layer - binary segmentation (1 class)
  const output = tf.layers
    .conv2d({
      filters: 1,
      kernelSize: 1,
      activation: 'sigmoid',
      padding: 'same',
    })
    .apply(up1)

  const model = tf.model({ inputs: input, outputs: output })
  return model
}

function encoderBlock(input, filters) {
  let x = tf.layers
    .conv2d({ filters, kernelSize: 3, padding: 'same', activation: 'relu' })
    .apply(input)
  x = tf.layers.batchNormalization().apply(x)
  x = tf.layers.conv2d({ filters, kernelSize: 3, padding: 'same', activation: 'relu' }).apply(x)
  x = tf.layers.batchNormalization().apply(x)
  return x
}

function decoderBlock(input, skipConnection, filters) {
  let x = tf.layers.upSampling2d({ size: [2, 2] }).apply(input)
  x = tf.layers.concatenate().apply([x, skipConnection])
  x = tf.layers.conv2d({ filters, kernelSize: 3, padding: 'same', activation: 'relu' }).apply(x)
  x = tf.layers.batchNormalization().apply(x)
  x = tf.layers.conv2d({ filters, kernelSize: 3, padding: 'same', activation: 'relu' }).apply(x)
  x = tf.layers.batchNormalization().apply(x)
  return x
}

// ============================================================
// PREPROCESSING
// ============================================================

/**
 * Preprocess image for model input
 * @param {HTMLImageElement|HTMLCanvasElement|ImageData} image
 * @param {number} targetHeight
 * @param {number} targetWidth
 * @returns {tf.Tensor4D} Preprocessed tensor [1, height, width, 3]
 */
export function preprocessImage(image, targetHeight = 128, targetWidth = 128) {
  return tf.tidy(() => {
    let tensor = tf.browser.fromPixels(image)
    tensor = tf.image.resizeBilinear(tensor, [targetHeight, targetWidth])
    tensor = tensor.div(255.0)
    return tensor.expandDims(0)
  })
}

// ============================================================
// TRAINING
// ============================================================

/**
 * Compile model with Dice Loss approximation and Adam optimizer
 */
export function compileModel(model, learningRate = 2e-4) {
  model.compile({
    optimizer: tf.train.adam(learningRate),
    loss: diceLoss,
    metrics: ['accuracy'],
  })
}

function diceLoss(yTrue, yPred) {
  return tf.tidy(() => {
    const smooth = 1e-5
    const intersection = yTrue.mul(yPred).sum()
    const union = yTrue.sum().add(yPred.sum())
    const dice = intersection.mul(2).add(smooth).div(union.add(smooth))
    return tf.scalar(1).sub(dice)
  })
}

/**
 * Train the model
 */
export async function trainModel(model, options = {}) {
  const {
    trainImages,
    trainMasks,
    valImages,
    valMasks,
    epochs = 10,
    batchSize = 8,
    onEpochEnd = null,
  } = options

  const callbacks = []
  if (onEpochEnd) {
    callbacks.push({
      onEpochEnd: (epoch, logs) => onEpochEnd(epoch, logs),
    })
  }

  const config = {
    epochs,
    batchSize,
    shuffle: true,
    callbacks,
  }

  if (valImages && valMasks) {
    config.validationData = [valImages, valMasks]
  }

  return await model.fit(trainImages, trainMasks, config)
}

// ============================================================
// INFERENCE
// ============================================================

/**
 * Predict segmentation mask for an image using the trained model
 */
export function predict(model, image, targetHeight = 128, targetWidth = 128, threshold = 0.5) {
  const input = preprocessImage(image, targetHeight, targetWidth)
  const logits = model.predict(input)
  input.dispose()

  const probMask = logits.squeeze()
  logits.dispose()

  const binaryMask = probMask.greater(threshold).cast('float32')

  return { probMask, binaryMask }
}

/**
 * Segment image using image processing (no training required)
 * Uses adaptive thresholding with Gaussian blur for foreground/background separation
 */
export async function segmentImage(image, options = {}) {
  const { threshold = null, blurSize = 5 } = options

  const imgTensor = tf.browser.fromPixels(image)
  const [height, width] = imgTensor.shape

  // Convert to grayscale
  const grayscale = tf.tidy(() => {
    const normalized = imgTensor.toFloat().div(255.0)
    const r = normalized.slice([0, 0, 0], [-1, -1, 1])
    const g = normalized.slice([0, 0, 1], [-1, -1, 1])
    const b = normalized.slice([0, 0, 2], [-1, -1, 1])
    return r.mul(0.299).add(g.mul(0.587)).add(b.mul(0.114)).squeeze()
  })

  imgTensor.dispose()

  // Apply blur using average pooling
  const blurred = tf.tidy(() => {
    const padded = grayscale.expandDims(0).expandDims(-1)
    const pooled = tf.avgPool(padded, blurSize, 1, 'same')
    return pooled.squeeze()
  })

  // Compute threshold
  let thresholdValue = threshold
  if (thresholdValue === null) {
    const data = await blurred.data()
    thresholdValue = computeOtsuThreshold(data)
  }

  // Apply threshold to create binary mask
  const mask = tf.tidy(() => {
    const darkMask = blurred.less(tf.scalar(thresholdValue)).cast('float32')
    const lightMask = blurred.greater(tf.scalar(thresholdValue)).cast('float32')

    const darkSum = darkMask.sum().dataSync()[0]
    const totalPixels = height * width
    const darkRatio = darkSum / totalPixels

    if (darkRatio > 0.05 && darkRatio < 0.7) {
      lightMask.dispose()
      return darkMask
    } else {
      darkMask.dispose()
      return lightMask
    }
  })

  blurred.dispose()
  grayscale.dispose()

  const maskData = await mask.data()
  return { mask, maskData, width, height }
}

function computeOtsuThreshold(data) {
  const numBins = 256
  const histogram = new Array(numBins).fill(0)

  for (let i = 0; i < data.length; i++) {
    const bin = Math.min(Math.floor(data[i] * numBins), numBins - 1)
    histogram[bin]++
  }

  const total = data.length
  let sumAll = 0
  for (let i = 0; i < numBins; i++) {
    sumAll += i * histogram[i]
  }

  let sumB = 0
  let wB = 0
  let maxVariance = 0
  let bestThreshold = 0

  for (let i = 0; i < numBins; i++) {
    wB += histogram[i]
    if (wB === 0) continue

    const wF = total - wB
    if (wF === 0) break

    sumB += i * histogram[i]
    const meanB = sumB / wB
    const meanF = (sumAll - sumB) / wF

    const variance = wB * wF * (meanB - meanF) * (meanB - meanF)
    if (variance > maxVariance) {
      maxVariance = variance
      bestThreshold = i
    }
  }

  return bestThreshold / numBins
}

/**
 * Convert prediction mask to ImageData for canvas rendering
 */
export async function maskToImageData(mask, width, height) {
  const resized = tf.tidy(() => {
    return tf.image.resizeBilinear(mask.expandDims(-1).expandDims(0), [height, width]).squeeze()
  })

  const data = await resized.data()
  resized.dispose()

  const imageData = new ImageData(width, height)
  for (let i = 0; i < data.length; i++) {
    const val = Math.round(data[i] * 255)
    const idx = i * 4
    imageData.data[idx] = val
    imageData.data[idx + 1] = val
    imageData.data[idx + 2] = val
    imageData.data[idx + 3] = 255
  }

  return imageData
}

// ============================================================
// METRICS
// ============================================================

export function computeIoU(predMask, gtMask) {
  return tf.tidy(() => {
    const pred = predMask.cast('float32')
    const gt = gtMask.cast('float32')
    const intersection = pred.mul(gt).sum()
    const union = pred.add(gt).sub(pred.mul(gt)).sum()
    const smooth = 1e-6
    const iou = intersection.add(smooth).div(union.add(smooth))
    return iou.dataSync()[0]
  })
}

export function computeDice(predMask, gtMask) {
  return tf.tidy(() => {
    const pred = predMask.cast('float32')
    const gt = gtMask.cast('float32')
    const intersection = pred.mul(gt).sum()
    const smooth = 1e-6
    const dice = intersection.mul(2).add(smooth).div(pred.sum().add(gt.sum()).add(smooth))
    return dice.dataSync()[0]
  })
}

export function getStats(predMask, gtMask) {
  return tf.tidy(() => {
    const pred = predMask.cast('float32')
    const gt = gtMask.cast('float32')
    const tp = pred.mul(gt).sum().dataSync()[0]
    const fp = pred.mul(tf.scalar(1).sub(gt)).sum().dataSync()[0]
    const fn = tf.scalar(1).sub(pred).mul(gt).sum().dataSync()[0]
    const tn = tf.scalar(1).sub(pred).mul(tf.scalar(1).sub(gt)).sum().dataSync()[0]
    return { tp, fp, fn, tn }
  })
}

// ============================================================
// MODEL SAVE / LOAD
// ============================================================

export async function saveModel(model, path = 'indexeddb://pet-segmentation') {
  await model.save(path)
}

export async function loadModel(path = 'indexeddb://pet-segmentation') {
  return await tf.loadLayersModel(path)
}

// ============================================================
// UTILITY
// ============================================================

export function imageFileToTensor(file, targetHeight = 128, targetWidth = 128) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const tensor = preprocessImage(img, targetHeight, targetWidth)
        resolve(tensor)
      }
      img.onerror = reject
      img.src = e.target.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export async function visualizeOverlay(canvas, image, mask, color = 'rgba(108, 99, 255, 0.4)') {
  const ctx = canvas.getContext('2d')
  const width = canvas.width
  const height = canvas.height

  ctx.drawImage(image, 0, 0, width, height)

  const maskImageData = await maskToImageData(mask, width, height)

  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = color

  const maskData = maskImageData.data
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      if (maskData[idx] > 128) {
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }

  ctx.globalCompositeOperation = 'source-over'
}
