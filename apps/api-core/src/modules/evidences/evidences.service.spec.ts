import { buildEvidenceHash } from './evidences.service';

describe('buildEvidenceHash', () => {
  it('is deterministic for the same evidence payload', () => {
    const payload = {
      eventId: 'evt-1',
      evidenceType: 'PHOTO',
      capturedAt: '2026-03-17T00:00:00.000Z',
      fileUrl: 'https://example.com/photo.jpg',
      gpsLat: -23.55,
      gpsLng: -46.63,
      deviceId: 'device-1',
    };

    expect(buildEvidenceHash(payload)).toBe(buildEvidenceHash(payload));
  });
});
