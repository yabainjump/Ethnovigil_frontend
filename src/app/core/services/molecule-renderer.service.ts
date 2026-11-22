import { Injectable } from '@angular/core';

interface RdkitMol { get_svg(width: number, height: number): string; delete(): void }
interface RdkitModule { get_mol(input: string): RdkitMol | null; version(): string }
type RdkitFactory = (options: { locateFile: (file: string) => string }) => Promise<RdkitModule>;

const SCRIPT_URL = 'assets/rdkit/RDKit_minimal.js';
const WASM_URL = 'assets/rdkit/RDKit_minimal.wasm';
const MAX_CACHED = 400;

/**
 * Dessin 2D des structures avec RDKit.js (WebAssembly, BSD-3-Clause), embarqué dans l'application : fonctionne hors
 * ligne. Le module (7 Mo) n'est chargé qu'à la première molécule affichée. Le SVG produit est servi en `data:` dans
 * une balise <img>, ce qui l'isole du document (aucun script exécuté).
 */
@Injectable({ providedIn: 'root' })
export class MoleculeRendererService {
  private module?: Promise<RdkitModule>;
  private readonly cache = new Map<string, string | null>();

  async image(smiles: string, width = 260, height = 200): Promise<string | null> {
    const key = `${width}x${height}:${smiles}`;
    if (this.cache.has(key)) return this.cache.get(key) ?? null;
    let url: string | null = null;
    try {
      const rdkit = await this.load();
      const molecule = smiles && smiles.length <= 4000 ? rdkit.get_mol(smiles) : null;
      if (molecule) {
        try { url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(molecule.get_svg(width, height))}`; }
        finally { molecule.delete(); }
      }
    } catch { url = null; }
    if (this.cache.size >= MAX_CACHED) this.cache.delete(this.cache.keys().next().value as string);
    this.cache.set(key, url);
    return url;
  }

  private load(): Promise<RdkitModule> {
    this.module ??= new Promise<RdkitFactory>((resolve, reject) => {
      const existing = (globalThis as { initRDKitModule?: RdkitFactory }).initRDKitModule;
      if (existing) { resolve(existing); return; }
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        const factory = (globalThis as { initRDKitModule?: RdkitFactory }).initRDKitModule;
        if (factory) resolve(factory); else reject(new Error('rdkit_unavailable'));
      };
      script.onerror = () => reject(new Error('rdkit_unavailable'));
      document.head.appendChild(script);
    }).then((factory) => factory({ locateFile: () => WASM_URL })).catch((error: unknown) => { this.module = undefined; throw error; });
    return this.module;
  }
}
