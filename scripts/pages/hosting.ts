// Resolve assets within the current GitHub project, including forks hosted in a subdirectory.
export const sharingEnabled = false
export const engineRoot = () => new URL('engine', document.baseURI).href
