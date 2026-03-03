import type { AssetResponse, LayoutJson } from '../types/layout';

const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:8000';

export const assetUrl = (pathOrUrl: string): string => {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  return `${API_BASE}${pathOrUrl}`;
};

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || 'Request failed');
  }
  return (await res.json()) as T;
}

export async function uploadAsset(file: File, kind: 'background' | 'signature'): Promise<AssetResponse> {
  const fd = new FormData();
  fd.append('file', file);

  const res = await fetch(`${API_BASE}/api/upload/${kind}`, {
    method: 'POST',
    body: fd,
  });

  return handleJson<AssetResponse>(res);
}

export async function previewPdf(payload: {
  layout_json: LayoutJson;
  background_asset_id: string;
  signature_asset_id?: string;
  sample_values: Record<string, string>;
  defaults: Record<string, string>;
}): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }
  return await res.blob();
}

export async function generateZip(payload: {
  csv: File;
  layout: LayoutJson;
  defaults: Record<string, string>;
  backgroundAssetId: string;
  signatureAssetId?: string;
}): Promise<Blob> {
  const fd = new FormData();
  fd.append('csv_file', payload.csv);
  fd.append('layout_json', JSON.stringify(payload.layout));
  fd.append('defaults_json', JSON.stringify(payload.defaults));
  fd.append('background_asset_id', payload.backgroundAssetId);
  if (payload.signatureAssetId) {
    fd.append('signature_asset_id', payload.signatureAssetId);
  }

  const res = await fetch(`${API_BASE}/api/generate`, {
    method: 'POST',
    body: fd,
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }
  return await res.blob();
}
