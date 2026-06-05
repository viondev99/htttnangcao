<template>
  <div class="home-page">
    <!-- HEADER -->
    <header>
      <div class="logo">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="9" cy="9" r="2" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
        Image Storage
      </div>
      <span class="header-badge">v1.0</span>
    </header>

    <!-- MAIN -->
    <main>
      <!-- Stats bar -->
      <div class="stats-bar">
        <div class="stat-card">
          <div class="stat-icon all">🖼️</div>
          <div class="stat-info">
            <span class="stat-label">Tổng ảnh</span>
            <span class="stat-value">{{ stats.all }}</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon raw">📷</div>
          <div class="stat-info">
            <span class="stat-label">Ảnh Raw</span>
            <span class="stat-value">{{ stats.raw }}</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon exe">✅</div>
          <div class="stat-info">
            <span class="stat-label">Ảnh Executed</span>
            <span class="stat-value">{{ stats.exe }}</span>
          </div>
        </div>
      </div>

      <!-- Upload section -->
      <div class="upload-section">
        <!-- RAW -->
        <div class="upload-card">
          <h3><span class="badge-raw">●</span> Upload ảnh cần phân vùng</h3>
          <div
            class="drop-zone"
            :class="{ 'drag-over': isDraggingRaw }"
            @dragover.prevent="isDraggingRaw = true"
            @dragleave="isDraggingRaw = false"
            @drop.prevent="handleDropRaw"
          >
            <input
              type="file"
              accept="image/*"
              aria-label="Chọn ảnh raw để upload"
              @change="handleFileRaw"
            />
            <template v-if="rawImageUrl">
              <img :src="rawImageUrl" alt="Ảnh đã upload" class="preview-image" />
            </template>
            <template v-else>
              <div class="drop-icon">📂</div>
              <div class="drop-text">Kéo thả hoặc <strong>click để chọn file</strong></div>
              <div class="drop-text" style="margin-top: 0.3rem; font-size: 0.72rem">
                JPEG · PNG · GIF · WebP · BMP · TIFF · SVG — tối đa 50 MB
              </div>
            </template>
          </div>
          <div v-if="uploadRaw.progress > 0" class="upload-progress" style="display: block">
            <div class="upload-progress-bar" :style="{ width: uploadRaw.progress + '%' }"></div>
          </div>
          <div
            v-if="uploadRaw.message"
            class="upload-result"
            :class="uploadRaw.status"
            style="display: block"
          >
            {{ uploadRaw.message }}
          </div>
        </div>

        <button class="prompt-btn" :disabled="!rawImageUrl || isSegmenting" @click="handlePrompt">
          <span v-if="isSegmenting">⏳ Đang xử lý...</span>
          <span v-else>🚀 Prompt</span>
        </button>

        <!-- EXECUTED -->
        <div class="upload-card">
          <h3><span class="badge-exe">●</span> Ảnh sau khi phân vùng</h3>
          <div class="drop-zone result-zone">
            <template v-if="segmentedImageUrl">
              <img :src="segmentedImageUrl" alt="Ảnh đã phân vùng" class="preview-image" />
            </template>
            <template v-else>
              <div class="drop-icon">🖼️</div>
              <div class="drop-text">Kết quả phân vùng sẽ hiển thị ở đây</div>
            </template>
          </div>
          <div v-if="segmentedImageUrl" class="image-actions preview-actions">
            <button class="btn-action download" @click="downloadSegmented">⬇ Tải xuống</button>
            <button class="btn-action delete" @click="clearSegmented">🗑 Xóa</button>
            <button class="btn-action download" @click="openLightbox(segmentedImageUrl)">
              🔍 Xem
            </button>
          </div>
        </div>
      </div>

      <!-- Gallery -->
      <div class="gallery-header">
        <h2>Thư viện ảnh</h2>
        <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap">
          <div class="tabs" role="tablist">
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'all' }"
              role="tab"
              :aria-selected="activeTab === 'all'"
              @click="activeTab = 'all'"
            >
              Tất cả
            </button>
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'raw' }"
              role="tab"
              :aria-selected="activeTab === 'raw'"
              @click="activeTab = 'raw'"
            >
              Raw
            </button>
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'executed' }"
              role="tab"
              :aria-selected="activeTab === 'executed'"
              @click="activeTab = 'executed'"
            >
              Executed
            </button>
          </div>
          <button
            class="refresh-btn"
            :class="{ spinning: isRefreshing }"
            aria-label="Làm mới"
            @click="refresh"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
            >
              <path d="M1 4v6h6M23 20v-6h-6" />
              <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" />
            </svg>
            Làm mới
          </button>
        </div>
      </div>

      <div class="image-grid">
        <div v-if="filteredImages.length === 0" class="state-box">
          <div class="state-icon">📭</div>
          <p>Chưa có ảnh nào</p>
        </div>
        <div v-for="image in filteredImages" :key="image.id" class="image-card">
          <img
            class="image-thumb"
            :src="image.url"
            :alt="image.name"
            @click="openLightbox(image.url)"
          />
          <div class="image-info">
            <div class="image-name">{{ image.name }}</div>
            <div class="image-meta">
              <span class="type-tag" :class="image.type">{{ image.type }}</span>
              <span>{{ image.size }}</span>
            </div>
            <div class="image-actions">
              <button class="btn-action download" @click="downloadImage(image)">⬇ Tải</button>
              <button class="btn-action delete" @click="deleteImage(image)">🗑 Xóa</button>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- LIGHTBOX -->
    <div
      class="lightbox"
      :class="{ open: lightboxOpen }"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh"
      @click.self="closeLightbox"
    >
      <button class="lightbox-close" aria-label="Đóng" @click="closeLightbox">✕</button>
      <img :src="lightboxSrc" alt="preview" />
    </div>

    <!-- TOASTS -->
    <div class="toast-container" aria-live="polite">
      <div v-for="toast in toasts" :key="toast.id" class="toast" :class="toast.type">
        {{ toast.message }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { segmentImage, maskToImageData } from '@/tensorflow/index.js'

// Stats
const stats = ref({ all: 0, raw: 0, exe: 0 })

// Upload state
const isDraggingRaw = ref(false)
const isDraggingExe = ref(false)
const uploadRaw = ref({ progress: 0, message: '', status: '' })
const uploadExe = ref({ progress: 0, message: '', status: '' })

// Segmentation state
const rawImageUrl = ref('')
const rawImageFile = ref(null)
const segmentedImageUrl = ref('')
const isSegmenting = ref(false)

// Gallery
const activeTab = ref('all')
const images = ref([])
const isRefreshing = ref(false)

const filteredImages = computed(() => {
  if (activeTab.value === 'all') return images.value
  return images.value.filter((img) => img.type === activeTab.value)
})

// Lightbox
const lightboxOpen = ref(false)
const lightboxSrc = ref('')

function openLightbox(url) {
  lightboxSrc.value = url
  lightboxOpen.value = true
}

function closeLightbox() {
  lightboxOpen.value = false
}

// Toasts
const toasts = ref([])
let toastId = 0

function showToast(message, type = 'info') {
  const id = ++toastId
  toasts.value.push({ id, message, type })
  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, 3000)
}

// Upload handlers
function handleFileRaw(event) {
  const file = event.target.files[0]
  if (file) {
    rawImageFile.value = file
    rawImageUrl.value = URL.createObjectURL(file)
    segmentedImageUrl.value = ''
    uploadFile(file, 'raw')
  }
}

function handleFileExe(event) {
  const file = event.target.files[0]
  if (file) uploadFile(file, 'executed')
}

function handleDropRaw(event) {
  isDraggingRaw.value = false
  const file = event.dataTransfer.files[0]
  if (file) {
    rawImageFile.value = file
    rawImageUrl.value = URL.createObjectURL(file)
    segmentedImageUrl.value = ''
    uploadFile(file, 'raw')
  }
}

function handleDropExe(event) {
  isDraggingExe.value = false
  const file = event.dataTransfer.files[0]
  if (file) uploadFile(file, 'executed')
}

function uploadFile(file, type) {
  const upload = type === 'raw' ? uploadRaw : uploadExe
  upload.value = { progress: 0, message: '', status: '' }

  // Simulate upload progress
  let progress = 0
  const interval = setInterval(() => {
    progress += 20
    upload.value.progress = progress
    if (progress >= 100) {
      clearInterval(interval)
      upload.value.message = `Upload thành công: ${file.name}`
      upload.value.status = 'success'
      showToast(`Đã upload ${file.name}`, 'success')
      // Add to gallery
      images.value.unshift({
        id: Date.now(),
        name: file.name,
        url: URL.createObjectURL(file),
        type,
        size: formatSize(file.size),
      })
      updateStats()
    }
  }, 200)
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function updateStats() {
  stats.value.all = images.value.length
  stats.value.raw = images.value.filter((i) => i.type === 'raw').length
  stats.value.exe = images.value.filter((i) => i.type === 'executed').length
}

// Actions
function refresh() {
  isRefreshing.value = true
  setTimeout(() => {
    isRefreshing.value = false
    showToast('Đã làm mới', 'info')
  }, 600)
}

function downloadImage(image) {
  const a = document.createElement('a')
  a.href = image.url
  a.download = image.name
  a.click()
  showToast(`Đang tải ${image.name}`, 'info')
}

function deleteImage(image) {
  images.value = images.value.filter((i) => i.id !== image.id)
  updateStats()
  showToast(`Đã xóa ${image.name}`, 'error')
}

// Segmented image actions
function downloadSegmented() {
  const a = document.createElement('a')
  a.href = segmentedImageUrl.value
  a.download = 'segmented_' + (rawImageFile.value?.name || 'image.png')
  a.click()
  showToast('Đang tải ảnh phân vùng', 'info')
}

function clearSegmented() {
  segmentedImageUrl.value = ''
  showToast('Đã xóa ảnh phân vùng', 'info')
}

// Segmentation - Prompt handler
async function handlePrompt() {
  if (!rawImageFile.value) {
    showToast('Vui lòng upload ảnh trước', 'error')
    return
  }

  isSegmenting.value = true
  showToast('Đang phân vùng ảnh...', 'info')

  try {
    // Load image into HTMLImageElement
    const img = await loadImage(rawImageUrl.value)

    // Run segmentation using TensorFlow.js image processing
    const { mask, width, height } = await segmentImage(img)

    // Create canvas to render result
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')

    // Draw original image
    ctx.drawImage(img, 0, 0, width, height)

    // Get mask as ImageData
    const maskImageData = await maskToImageData(mask, width, height)

    // Overlay segmented area with semi-transparent color
    for (let i = 0; i < maskImageData.data.length; i += 4) {
      if (maskImageData.data[i] > 128) {
        const px = i / 4
        const x = px % width
        const y = Math.floor(px / width)
        ctx.fillStyle = 'rgba(108, 99, 255, 0.45)'
        ctx.fillRect(x, y, 1, 1)
      }
    }

    // Convert canvas to blob URL
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    segmentedImageUrl.value = URL.createObjectURL(blob)

    // Dispose tensor
    mask.dispose()

    showToast('Phân vùng hoàn tất!', 'success')
  } catch (err) {
    console.error('Segmentation error:', err)
    showToast('Lỗi khi phân vùng: ' + err.message, 'error')
  } finally {
    isSegmenting.value = false
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}
</script>

<style lang="scss" scoped>
@import './home.scss';
</style>
