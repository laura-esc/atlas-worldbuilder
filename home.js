const $ = (id) => document.getElementById(id);

async function openStudio(project, dirty) {
  const previous = await loadSession();
  if (previous?.dirty && !confirm(`"${previous.project.name}" has unsaved changes. Discard them?`)) {
    location.href = "studio.html";  // go back to it instead
    return;
  }
  await storeSession({ project, dirty });
  location.href = "studio.html";
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function imageSize(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("That image could not be loaded."));
    img.src = src;
  });
}

$("new-button").onclick = () => {
  $("new-form").reset();
  $("new-error").textContent = "";
  $("new-dialog").showModal();
};
$("new-cancel").onclick = () => $("new-dialog").close();

$("new-form").onsubmit = async (event) => {
  event.preventDefault();
  const { worldName, map } = event.target.elements;
  try {
    const file = map.files[0];
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("The map must be a PNG, JPG or WEBP image.");
    }
    const image = await readAsDataURL(file);
    const size = await imageSize(image);
    await openStudio({ version: 1, name: worldName.value.trim() || "Untitled",
                 map: { ...size, image }, countries: [], locations: [], events: [] }, true);
  } catch (error) {
    $("new-error").textContent = error.message;
  }
};

function checkProject(p) {
  if (p && p.cities && !p.locations) {  // projects saved before the rename
    p.locations = p.cities;
    delete p.cities;
  }
  const isEntry = (e) => e && typeof e.name === "string" && typeof e.description === "string";
  const ok = p && p.version === 1 && typeof p.name === "string"
    && p.map && p.map.width > 0 && p.map.height > 0
    && /^data:image\/(png|jpeg|webp);base64,/.test(p.map.image)
    && ["countries", "locations", "events"].every((k) => Array.isArray(p[k]) && p[k].every(isEntry))
    && p.countries.every((c) => Array.isArray(c.borders) && c.borders.every(Array.isArray));
  if (!ok) throw new Error("That file isn't a Map Studio project.");
  return p;
}

$("open-button").onclick = () => $("open-input").click();
$("open-input").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";  // lets you pick the same file again
  if (!file) return;
  $("home-error").textContent = "";
  try {
    const project = checkProject(JSON.parse(await file.text()));
    await openStudio(project, false);
  } catch (error) {
    $("home-error").textContent = `Could not open: ${error.message}`;
  }
};