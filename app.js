const $ = (id) => document.getElementById(id);
const video = $("video"), preview = $("preview"), placeholder = $("placeholder");
let stream = null, imageData = null, lastReport = "";

function setImage(dataUrl) {
  imageData = dataUrl;
  preview.src = dataUrl;
  preview.hidden = false;
  video.hidden = true;
  placeholder.hidden = true;
  $("analyze").disabled = false;
}
function stopCamera() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  $("capture").disabled = true;
}
$("startCamera").addEventListener("click", async () => {
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }
    });
    video.srcObject = stream;
    video.hidden = false; preview.hidden = true; placeholder.hidden = true;
    $("capture").disabled = false;
    $("cameraStatus").textContent = "Back camera active. Fill the frame and keep the item in focus.";
  } catch (err) {
    $("cameraStatus").textContent = "Camera unavailable: " + (err.message || "permission denied") + ". Use Upload photo instead.";
  }
});
$("capture").addEventListener("click", () => {
  if (!video.videoWidth) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1800 / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  setImage(canvas.toDataURL("image/jpeg", .88));
  $("cameraStatus").textContent = "Image captured. Add details and run the assessment.";
  stopCamera();
});
$("fileInput").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { $("cameraStatus").textContent = "Please choose an image file."; return; }
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  setImage(data);
  stopCamera();
  $("cameraStatus").textContent = `${file.name} ready for analysis.`;
});
$("analyze").addEventListener("click", async () => {
  if (!imageData) return;
  const button = $("analyze");
  button.disabled = true; button.textContent = "Analyzing image…";
  $("results").hidden = false; $("report").textContent = "Inspecting visible details. This can take a little while.";
  try {
    const response = await fetch("/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: imageData, category: $("category").value, condition: $("condition").value,
        currency: $("currency").value, notes: $("notes").value
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    lastReport = data.analysis;
    renderReport(lastReport);
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    $("report").innerHTML = `<p class="error"></p>`;
    $("report").querySelector("p").textContent = err.message;
  } finally {
    button.disabled = false; button.innerHTML = 'Analyze item <span>↗</span>';
  }
});
function renderReport(text) {
  const root = $("report"); root.replaceChildren();
  // Render plain text safely; format Markdown headings and bullets without injecting HTML.
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const h = trimmed.match(/^#{1,3}\s+(.+)/);
    if (h) { const el = document.createElement("h3"); el.textContent = h[1].toUpperCase(); root.append(el); }
    else if (/^[-*]\s+/.test(trimmed)) { const el = document.createElement("p"); el.textContent = "• " + trimmed.replace(/^[-*]\s+/, ""); root.append(el); }
    else { const el = document.createElement("p"); el.textContent = trimmed.replace(/\*\*/g, ""); root.append(el); }
  }
}
$("copy").addEventListener("click", async () => {
  if (!lastReport) return;
  await navigator.clipboard.writeText(lastReport);
  $("copy").textContent = "Copied";
  setTimeout(() => $("copy").textContent = "Copy report", 1400);
});
$("newScan").addEventListener("click", () => {
  imageData = null; lastReport = "";
  preview.hidden = true; video.hidden = true; placeholder.hidden = false;
  $("fileInput").value = ""; $("analyze").disabled = true; $("results").hidden = true;
  $("cameraStatus").textContent = "Ready for the next item.";
  window.scrollTo({ top: 0, behavior: "smooth" });
});
window.addEventListener("pagehide", stopCamera);