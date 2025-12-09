const MAX_CAPTURES = 3;
const PHOTO_WIDTH = 320;
const PHOTO_HEIGHT = 240;

let capturedImagesData = [];
let stream = null;
let currentFilter = "none";
let currentFrame = "none";
let emotionDetectionInterval = null;
let faceApiCanvas = null;

const video = document.getElementById("webcamVideo");
const photoCanvas = document.getElementById("photoCanvas");
const finalCanvas = document.getElementById("finalCanvas");
const ctxPhoto = photoCanvas.getContext("2d");
const ctxFinal = finalCanvas.getContext("2d");

const startButton = document.getElementById("startButton");
const resetButton = document.getElementById("resetButton");
const applyFrameButton = document.getElementById("applyFrameButton");
const loader = document.getElementById("loader");

const countdownOverlay = document.getElementById("countdownOverlay");
const countdownText = document.getElementById("countdownText");
const photostripResult = document.getElementById("photostripResult");
const downloadLink = document.getElementById("downloadLink");

const filterSelect = document.getElementById("filterSelect");
const frameSelect = document.getElementById("frameSelect");
const resultContainer = document.getElementById("result-container");

async function initializeApp() {
  try {
    if (typeof faceapi === "undefined") {
      throw new Error("Face-API.js belum dimuat");
    }

    loader.textContent = "Loading AI Models...";

    const MODEL_URL = "https://justadudewhohacks.github.io/face-api.js/models";

    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
    ]);

    console.log("✅ Model Face-API berhasil dimuat");

    await startCamera();
  } catch (error) {
    console.error("❌ Error inisialisasi:", error);
    loader.textContent = "❌ Gagal memuat AI Model";
    loader.style.color = "red";

    try {
      await startCamera();
      alert(
        "⚠️ Deteksi emosi tidak tersedia, tapi kamera bisa digunakan untuk foto."
      );
    } catch (camError) {
      alert("❌ Gagal mengakses kamera: " + camError.message);
    }
  }
}

async function startCamera() {
  try {
    loader.textContent = "Mengakses Kamera...";

    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
    });

    video.srcObject = stream;

    video.onloadedmetadata = () => {
      loader.style.opacity = "0";
      setTimeout(() => {
        loader.style.display = "none";
        startButton.disabled = false;

        // Mulai deteksi emosi real-time
        startEmotionDetection();
      }, 500);
    };
  } catch (error) {
    console.error("❌ Error akses kamera:", error);
    alert("Gagal mengakses kamera. Pastikan izin diberikan.");
  }
}

function startEmotionDetection() {
  if (typeof faceapi === "undefined") {
    console.warn("⚠️ Face-API tidak tersedia, deteksi emosi dinonaktifkan");
    return;
  }

  if (faceApiCanvas) {
    faceApiCanvas.remove();
    faceApiCanvas = null;
  }

  faceApiCanvas = faceapi.createCanvasFromMedia(video);
  document.querySelector(".scanner-container").append(faceApiCanvas);

  const displaySize = {
    width: video.videoWidth,
    height: video.videoHeight,
  };
  faceapi.matchDimensions(faceApiCanvas, displaySize);

  emotionDetectionInterval = setInterval(async () => {
    try {
      const detections = await faceapi
        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceExpressions();

      const resizedDetections = faceapi.resizeResults(detections, displaySize);

      const ctx = faceApiCanvas.getContext("2d");
      ctx.clearRect(0, 0, faceApiCanvas.width, faceApiCanvas.height);

      resizedDetections.forEach((detection) => {
        const expressions = detection.expressions;

        // Cari emosi dominan
        const dominantExpressionName = Object.keys(expressions).reduce((a, b) =>
          expressions[a] > expressions[b] ? a : b
        );
        const dominantScore = expressions[dominantExpressionName];

        let finalLabel = "Netral";
        let color = "#00f3ff"; // Cyan

        if (dominantExpressionName === "happy") {
          finalLabel = "Senang";
          color = "#00ff00"; // Hijau
        } else if (
          ["sad", "angry", "fearful", "disgusted"].includes(
            dominantExpressionName
          )
        ) {
          finalLabel = "Sedih";
          color = "#ff0055"; // Merah
        }

        const textLabel = `${finalLabel} ${(dominantScore * 100).toFixed(0)}%`;

        // Gambar kotak kustom
        const box = detection.detection.box;
        const drawBox = new faceapi.draw.DrawBox(box, {
          label: textLabel,
          boxColor: color,
          drawLabelOptions: {
            fontColor: "#ffffff",
            backgroundColor: color,
            fontSize: 16,
          },
        });
        drawBox.draw(faceApiCanvas);
      });
    } catch (error) {
      console.error("Error deteksi emosi:", error);
    }
  }, 100);
}

function stopEmotionDetection() {
  if (emotionDetectionInterval) {
    clearInterval(emotionDetectionInterval);
    emotionDetectionInterval = null;
  }
}

function hideEmotionCanvas() {
  if (faceApiCanvas) {
    // Bersihkan canvas
    const ctx = faceApiCanvas.getContext("2d");
    ctx.clearRect(0, 0, faceApiCanvas.width, faceApiCanvas.height);

    // Sembunyikan canvas
    faceApiCanvas.style.display = "none";
  }
}

function showEmotionCanvas() {
  if (faceApiCanvas) {
    faceApiCanvas.style.display = "block";
  }
}

async function startPhotoboothSession() {
  // Reset UI
  startButton.classList.add("hidden");
  resetButton.classList.add("hidden");
  applyFrameButton.classList.add("hidden");
  resultContainer.classList.add("hidden");
  capturedImagesData = [];

  // Disable menu
  filterSelect.disabled = true;
  frameSelect.disabled = true;

  // HILANGKAN kotak deteksi emosi saat foto
  stopEmotionDetection();
  hideEmotionCanvas();

  // Loop ambil 3 foto
  for (let i = 0; i < MAX_CAPTURES; i++) {
    console.log(`📸 Mengambil foto ke-${i + 1}`);
    await runCountdown(3);
    capturePhoto();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // Selesai, TAMPILKAN lagi deteksi emosi
  showEmotionCanvas();
  startEmotionDetection();

  // Tampilkan tombol proses
  filterSelect.disabled = false;
  frameSelect.disabled = false;
  applyFrameButton.classList.remove("hidden");
  resetButton.classList.remove("hidden");

  console.log("✅ Capture selesai. Silakan pilih frame.");
}

function runCountdown(initialCount) {
  return new Promise((resolve) => {
    let count = initialCount;
    countdownOverlay.style.display = "flex";
    countdownText.textContent = count;

    const interval = setInterval(() => {
      count--;
      countdownText.textContent = count > 0 ? count : "📸";

      if (count < 0) {
        clearInterval(interval);
        countdownOverlay.style.display = "none";
        resolve();
      }
    }, 1000);
  });
}

function resetSession() {
  capturedImagesData = [];
  startButton.classList.remove("hidden");
  resetButton.classList.add("hidden");
  applyFrameButton.classList.add("hidden");
  resultContainer.classList.add("hidden");
  photostripResult.style.backgroundImage = "none";

  // Reset menu
  applyFilterToVideo("none");
  filterSelect.value = "none";
  frameSelect.value = "none";
  currentFrame = "none";

  filterSelect.disabled = false;
  frameSelect.disabled = false;

  // Tampilkan kembali dan restart deteksi emosi
  showEmotionCanvas();
  startEmotionDetection();
}

function capturePhoto() {
  photoCanvas.width = PHOTO_WIDTH;
  photoCanvas.height = PHOTO_HEIGHT;

  // Ambil gambar dari video
  ctxPhoto.drawImage(video, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);

  // Terapkan filter jika ada
  if (currentFilter === "grayscale") {
    applyGrayscaleToPixels(ctxPhoto, PHOTO_WIDTH, PHOTO_HEIGHT);
  }
  // Filter lain bisa ditambahkan di sini

  // Simpan ke array
  const imageDataURL = photoCanvas.toDataURL("image/png");
  capturedImagesData.push(imageDataURL);
}

function applyGrayscaleToPixels(ctx, width, height) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const avg = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    data[i] = avg;
    data[i + 1] = avg;
    data[i + 2] = avg;
  }
  ctx.putImageData(imageData, 0, 0);
}

function applyFilterToVideo(filterName) {
  video.className = "";
  if (filterName !== "none") {
    video.classList.add(`${filterName}-filter`);
  }
  currentFilter = filterName;
}

function processAndDisplayStrip() {
  if (capturedImagesData.length === MAX_CAPTURES) {
    stitchPhotos(capturedImagesData, currentFrame);
    applyFrameButton.classList.add("hidden");
  } else {
    alert("Belum ada foto yang diambil!");
  }
}

function stitchPhotos(imagesDataArray, frameToApply) {
  const totalHeight = PHOTO_HEIGHT * imagesDataArray.length;

  finalCanvas.width = PHOTO_WIDTH;
  finalCanvas.height = totalHeight;

  let loadedPhotosCount = 0;

  // Tempelkan semua foto
  imagesDataArray.forEach((dataURL, index) => {
    const img = new Image();

    img.onload = function () {
      const yPosition = index * PHOTO_HEIGHT;
      ctxFinal.drawImage(img, 0, yPosition, PHOTO_WIDTH, PHOTO_HEIGHT);

      loadedPhotosCount++;

      // Jika semua foto sudah ditempel, overlay frame
      if (loadedPhotosCount === imagesDataArray.length) {
        applyFrameOverlay(frameToApply, totalHeight);
      }
    };
    img.src = dataURL;
  });
}

function applyFrameOverlay(frameName, totalHeight) {
  if (frameName !== "none") {
    const frameImg = new Image();

    frameImg.onload = function () {
      ctxFinal.drawImage(frameImg, 0, 0, PHOTO_WIDTH, totalHeight);
      finishStitching();
    };

    frameImg.onerror = function () {
      console.warn("⚠️ Frame tidak ditemukan, lanjut tanpa frame");
      finishStitching();
    };

    frameImg.src = `assets/frame_${frameName}.png`;
  } else {
    finishStitching();
  }
}

function finishStitching() {
  const finalStripURL = finalCanvas.toDataURL("image/png");

  photostripResult.style.backgroundImage = `url(${finalStripURL})`;
  resultContainer.classList.remove("hidden");

  downloadLink.href = finalStripURL;
  downloadLink.classList.remove("hidden");

  console.log("✅ Photo strip selesai!");
}

startButton.addEventListener("click", startPhotoboothSession);
resetButton.addEventListener("click", resetSession);
applyFrameButton.addEventListener("click", processAndDisplayStrip);

filterSelect.addEventListener("change", (e) => {
  applyFilterToVideo(e.target.value);
});

frameSelect.addEventListener("change", (e) => {
  currentFrame = e.target.value;
});

initializeApp();
