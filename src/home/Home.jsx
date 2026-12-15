import { useRef, useState } from "react";
import { loadSession, storeSession, readAsDataURL, imageSize } from "../shared/storage.js";
import { checkProject, IMAGE_TYPES } from "../shared/project.js";

async function openStudio(project, dirty) {
  const previous = await loadSession();
  if (previous?.dirty && !confirm(`"${previous.project.name}" has unsaved changes. Discard them?`)) {
    location.href = "studio.html";  // go back to it instead
    return;
  }
  await storeSession({ project, dirty });
  location.href = "studio.html";
}

export default function Home() {
  const dialog = useRef(null);
  const form = useRef(null);
  const openInput = useRef(null);
  const [newError, setNewError] = useState("");
  const [homeError, setHomeError] = useState("");

  const startNew = () => {
    form.current.reset();
    setNewError("");
    dialog.current.showModal();
  };

  const create = async (event) => {
    event.preventDefault();
    const { worldName, map } = event.target.elements;
    try {
      const file = map.files[0];
      if (!IMAGE_TYPES.includes(file.type)) {
        throw new Error("The map must be a PNG, JPG or WEBP image.");
      }
      const image = await readAsDataURL(file);
      const size = await imageSize(image);
      await openStudio({ version: 1, name: worldName.value.trim() || "Untitled",
                         map: { ...size, image }, countries: [], locations: [], events: [] }, true);
    } catch (error) {
      setNewError(error.message);
    }
  };

  const openFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";  // lets you pick the same file again
    if (!file) return;
    setHomeError("");
    try {
      const project = checkProject(JSON.parse(await file.text()));
      await openStudio(project, false);
    } catch (error) {
      setHomeError(`Could not open: ${error.message}`);
    }
  };

  return (
    <>
      <main id="home">
        <header>
          <p className="brand">Atlas Worldtracker</p>
          <h1>Every story begins<br />with a map.</h1>
          <p className="lead">Chart your borders, create your locations and record the history that binds them.</p>
          <div className="actions">
            <button id="new-button" className="big" onClick={startNew}>Start new world</button>
            <button id="open-button" className="big secondary" onClick={() => openInput.current.click()}>Open project</button>
          </div>
          <input id="open-input" type="file" accept=".json" hidden ref={openInput} onChange={openFile} />
          <p id="home-error" className="error" role="alert">{homeError}</p>
        </header>
        <section>
          <h2>How it works</h2>
          <ol>
            <li><span>1.</span><h3>Upload your map</h3><p>Bring a PNG, JPG or WEBP of your land. (Max 4000 x 4000 px)</p></li>
            <li><span>2.</span><h3>Fill it with life</h3><p>Draw borders, pin locations and write down events.</p></li>
            <li><span>3.</span><h3>Save to your computer</h3><p>Download your project and open it again whenever you want to consult or edit it.</p></li>
          </ol>
        </section>
      </main>

      <dialog id="new-dialog" ref={dialog}>
        <form id="new-form" ref={form} onSubmit={create}>
          <h2>New world</h2>
          <label>World name <input name="worldName" maxLength={100} required /></label>
          <label>Map image <input name="map" type="file" accept="image/png,image/jpeg,image/webp" required /></label>
          <p id="new-error" className="error" role="alert">{newError}</p>
          <div className="row">
            <button>Create</button>
            <button type="button" id="new-cancel" className="secondary" onClick={() => dialog.current.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
