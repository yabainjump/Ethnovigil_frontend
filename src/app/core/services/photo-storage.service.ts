import { inject, Injectable } from '@angular/core';
import { Camera, EncodingType, MediaTypeSelection, type MediaResult } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import type { BotanicalPhoto, PhotoType } from '../models/observation.model';

const MAX_PHOTO_SIZE = 12 * 1024 * 1024;
@Injectable({ providedIn: 'root' })
export class PhotoStorageService {
  private readonly repository = inject(ETHNOBOTANY_REPOSITORY);
  async takePhoto(observationId: string, type: PhotoType, caption = ''): Promise<BotanicalPhoto> {
    return this.persistResult(observationId, type, caption, await Camera.takePhoto({ quality: 82, targetWidth: 1920, targetHeight: 1920, correctOrientation: true, encodingType: EncodingType.JPEG, includeMetadata: true }));
  }
  async choosePhoto(observationId: string, type: PhotoType, caption = ''): Promise<BotanicalPhoto> {
    const result = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, allowMultipleSelection: false, quality: 82, targetWidth: 1920, targetHeight: 1920, includeMetadata: true });
    if (!result.results[0]) throw new Error('Aucune photographie sélectionnée.');
    return this.persistResult(observationId, type, caption, result.results[0]);
  }
  async preview(photo: BotanicalPhoto): Promise<string> {
    const content = await this.repository.readPhoto(photo.id); if (content instanceof Blob) return URL.createObjectURL(content);
    if (typeof content === 'string') { const result = await Filesystem.getUri({ directory: Directory.Data, path: content }); return Capacitor.convertFileSrc(result.uri); }
    throw new Error('Photographie introuvable.');
  }
  async remove(photo: BotanicalPhoto): Promise<void> {
    await this.repository.markPhotoForDeletion(photo.id);
    if (photo.transferStatus === 'uploaded') return;
    if (Capacitor.isNativePlatform()) { try { await Filesystem.deleteFile({ directory: Directory.Data, path: photo.localPath }); } catch (error) { throw new Error('Suppression du fichier impossible; la photographie reste marquée à supprimer.', { cause: error }); } }
    await this.repository.deletePhotoMetadata(photo.id);
  }
  private async persistResult(observationId: string, type: PhotoType, caption: string, result: MediaResult): Promise<BotanicalPhoto> {
    const bytes = await resultBytes(result); if (bytes.byteLength > MAX_PHOTO_SIZE) throw new Error('La photographie dépasse la limite de 12 Mo.');
    const format = (result.metadata?.format ?? 'jpeg').toLowerCase();
    if (!['jpg', 'jpeg', 'png'].includes(format)) throw new Error('Seules les images JPEG et PNG sont acceptées.');
    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
    const id = crypto.randomUUID(); const extension = mimeType === 'image/png' ? 'png' : 'jpg'; const path = `observations/${observationId}/${id}.${extension}`;
    const createdAt = new Date().toISOString();
    const photo: BotanicalPhoto = { id, observationId, type, localPath: Capacitor.isNativePlatform() ? path : `indexeddb://photo/${id}`, mimeType, size: bytes.byteLength, sha256: await sha256(bytes), createdAt, caption: caption.trim(), deletionState: 'active', transferStatus: 'pending', transferAttempts: 0, nextTransferAt: createdAt };
    if (Capacitor.isNativePlatform()) { await Filesystem.writeFile({ directory: Directory.Data, path, data: bytesToBase64(bytes), recursive: true }); try { await this.repository.addPhoto(photo); } catch (error) { await Filesystem.deleteFile({ directory: Directory.Data, path }).catch(() => undefined); throw error; } }
    else { await this.repository.addPhoto(photo, new Blob([bytes.slice().buffer], { type: mimeType })); }
    return photo;
  }
}
async function resultBytes(result: MediaResult): Promise<Uint8Array> {
  if (Capacitor.isNativePlatform()) { if (!result.uri) throw new Error('Fichier photo absent.'); const file = await Filesystem.readFile({ path: result.uri }); if (typeof file.data !== 'string') return new Uint8Array(await file.data.arrayBuffer()); return base64ToBytes(file.data); }
  if (result.thumbnail) return base64ToBytes(result.thumbnail);
  if (result.webPath) return new Uint8Array(await (await fetch(result.webPath)).arrayBuffer());
  throw new Error('Contenu photo absent.');
}
function base64ToBytes(value: string): Uint8Array { const raw = atob(value.includes(',') ? value.slice(value.indexOf(',') + 1) : value); return Uint8Array.from(raw, (char) => char.charCodeAt(0)); }
function bytesToBase64(bytes: Uint8Array): string { let binary = ''; for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)); return btoa(binary); }
async function sha256(bytes: Uint8Array): Promise<string> { const buffer = await crypto.subtle.digest('SHA-256', bytes as BufferSource); return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join(''); }
