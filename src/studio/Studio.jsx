import { useEffect, useState } from "react";
import { loadSession } from "../shared/storage.js";
import { normalizeProject } from "../shared/project.js";
import Editor from "./Editor.jsx";

// On page load, open whatever the home page handed over
export default function Studio() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    loadSession().then((stored) => {
      if (!stored) return location.replace("index.html");
      setSession({ project: normalizeProject(stored.project), unsaved: stored.dirty });
    });
  }, []);

  if (!session) return null;
  return <Editor project={session.project} unsaved={session.unsaved} />;
}
