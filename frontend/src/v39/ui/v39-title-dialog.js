import "./v39-title-dialog.css";

// Shared native title subdialog. Callers provide content and own its state.
export function createV39TitleDialog(id, titleId) {
  if (document.getElementById(id)) return null;
  const dialog = document.createElement("dialog");
  dialog.id = id;
  dialog.classList.add("v39-title-dialog");
  dialog.setAttribute("aria-labelledby", titleId);
  return dialog;
}

export function showV39TitleDialog(dialog, closeButton, trigger = document.activeElement) {
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (trigger?.isConnected && !trigger.disabled) trigger.focus();
  }, {once:true});
  document.body.append(dialog);
  try {
    dialog.showModal();
  } catch (error) {
    dialog.remove();
    throw error;
  }
}
