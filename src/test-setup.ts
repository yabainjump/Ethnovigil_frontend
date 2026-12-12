// Polyfills for running unit tests under jsdom (the default Vitest environment).
// Ionic components such as ion-menu and ion-split-pane query `window.matchMedia`,
// which jsdom does not implement.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// jsdom 27 connaît `HTMLDialogElement` mais n'expose que l'attribut `open` : ni `show()`, ni `showModal()`,
// ni `close()`. La console d'administration (ADR-0032) ouvre ses confirmations sur cet élément. Ce complément
// se borne à ouvrir, fermer et annoncer la fermeture : le fond assombri, le piège au clavier et la touche
// Échap restent l'affaire du navigateur et se vérifient à l'écran, pas ici.
const dialogs = window.HTMLDialogElement.prototype as HTMLDialogElement & {
  showModal?: () => void; show?: () => void; close?: (returnValue?: string) => void;
};
if (!dialogs.showModal) {
  const open = (element: HTMLDialogElement) => { element.setAttribute('open', ''); };
  dialogs.show = function show(this: HTMLDialogElement) { open(this); };
  dialogs.showModal = function showModal(this: HTMLDialogElement) { open(this); };
  dialogs.close = function close(this: HTMLDialogElement, returnValue?: string) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    if (returnValue !== undefined) this.returnValue = returnValue;
    setTimeout(() => this.dispatchEvent(new Event('close')), 0);
  };
}
