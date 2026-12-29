import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { R2Bucket } from '../worker/cloudflareTypes';
import { createWorkerApp } from '../worker/index';
import type { Env } from '../worker/types';
import {
  buildQrMatrixSvgData,
  buildWorkerVerifyUrl,
  computeDuplexCardChunks,
  findMemberMatchingScannedQr,
  parseScannedAttendanceQr,
  resolveIdCardDimensionsMm,
} from '@/entities/project/manpowerIdCard';
import { createCleanBaselineProject } from '@/entities/project/mast2Baseline';
import { ManpowerIdCardSheet } from '@/widgets/manpower/ManpowerIdCardSheet';
import { createTestD1 } from './helpers/d1';

describe('Manpower ID card generation, duplex layout, QR verification & attendance scan', () => {
  it('resolves CR80 / preset / custom card dimensions and duplex mirrored row alignment', () => {
    const cr80 = resolveIdCardDimensionsMm(undefined, { preset: 'cr80_landscape' });
    expect(cr80.widthMm).toBe(85.6);
    expect(cr80.heightMm).toBe(53.98);
    expect(cr80.orientation).toBe('landscape');

    const portrait = resolveIdCardDimensionsMm(undefined, { preset: 'cr80_portrait' });
    expect(portrait.widthMm).toBe(53.98);
    expect(portrait.heightMm).toBe(85.6);
    expect(portrait.orientation).toBe('portrait');

    const custom = resolveIdCardDimensionsMm(undefined, {
      preset: 'custom',
      widthMm: 95,
      heightMm: 60,
    });
    expect(custom.widthMm).toBe(95);
    expect(custom.heightMm).toBe(60);

    const chunks = computeDuplexCardChunks(['A', 'B', 'C'], 2, 2);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].front).toEqual(['A', 'B', 'C', null]);
    expect(chunks[0].backMirrored).toEqual(['B', 'A', null, 'C']);
  });

  it('builds verifiable QR URLs, matrix SVGs, and parses scanned QRs for attendance', () => {
    const project = createCleanBaselineProject();
    project.manpowerRoster = [
      {
        id: 'mp-100',
        name: 'Roberto Santos',
        category: 'civil_works',
        position: 'Steelman',
        dailyRatePhp: 750,
        active: true,
        employeeIdNo: 'GSL-042',
        idExpirationDate: '2027-12-31',
      },
    ];

    const url = buildWorkerVerifyUrl(
      'proj-1',
      'mp-100',
      'GSL-042',
      'https://example.workers.dev'
    );
    expect(url).toBe('https://example.workers.dev/verify-id/proj-1/mp-100?code=GSL-042');

    const qr = buildQrMatrixSvgData(url);
    expect(qr.size).toBeGreaterThan(20);
    expect(qr.rects.length).toBeGreaterThan(50);
    expect(qr.svgDataUri).toContain('data:image/svg+xml');

    const parsedUrl = parseScannedAttendanceQr(url);
    expect(parsedUrl.projectId).toBe('proj-1');
    expect(parsedUrl.memberId).toBe('mp-100');
    expect(parsedUrl.code).toBe('GSL-042');

    const matchedByUrl = findMemberMatchingScannedQr(
      project.manpowerRoster,
      parsedUrl
    );
    expect(matchedByUrl?.id).toBe('mp-100');

    const parsedCode = parseScannedAttendanceQr('gsl-042');
    const matchedByCode = findMemberMatchingScannedQr(
      project.manpowerRoster,
      parsedCode
    );
    expect(matchedByCode?.id).toBe('mp-100');
  });

  it('renders front & auto-generated back ID cards with QR, photo placeholder, logo, expiry, and brief details', () => {
    const project = createCleanBaselineProject();
    project.projectName = 'Mast Tower 2';
    project.contractor = 'GSL Utility Builders';
    const members = [
      {
        id: 'mp-1',
        name: 'Elena Reyes',
        category: 'civil_works' as const,
        position: 'Site Engineer' as const,
        dailyRatePhp: 1200,
        active: true,
        employeeIdNo: 'GSL-001',
        idIssuedDate: '2026-01-01',
        idExpirationDate: '2027-12-31',
        bloodType: 'O+',
        emergencyContactName: 'Mario Reyes',
        emergencyContactPhone: '09171234567',
        address: 'Naga City',
      },
    ];

    const duplexHtml = renderToStaticMarkup(
      createElement(ManpowerIdCardSheet, {
        project,
        projectId: 'proj-1',
        members,
        config: {
          backHeaderTitle: 'OFFICIAL WORKER PASS',
          backBriefDetails: 'Wear full PPE at all times inside project zone.',
          backHotline: '+63 917 555 0100',
          backAuthorizedBy: 'Engr. Cruz',
          defaultSizePreset: 'cr80_landscape',
        },
        printLayout: 'duplex_long_edge',
        origin: 'https://site.test',
      })
    );
    expect(duplexHtml).toContain('width:85.6mm;height:53.98mm');
    expect(duplexHtml).toContain('rounded-[2.5mm]');
    expect(duplexHtml).not.toContain('bg-white rounded-[1mm] p-[0.6mm]');
    expect(duplexHtml).not.toContain('line-clamp-4');
    expect(duplexHtml).toContain('Elena Reyes');
    expect(duplexHtml).toContain('GSL-001');
    expect(duplexHtml).toContain('OFFICIAL WORKER PASS');
    expect(duplexHtml).toContain('Wear full PPE at all times inside project zone.');
    expect(duplexHtml).toContain('2027-12-31');
    expect(duplexHtml).toContain('Mario Reyes');
    expect(duplexHtml).toContain('<svg');

    const longNotice =
      'This identification card remains the property of GSL Utility Builders OPC. Personnel must surrender this pass upon completion of assignment, wear approved hard hats, safety harness, and insulated footwear in active mast tower zones, and report any lost badge immediately to the Site Safety Officer or Project Office for deactivation.';
    const squareCornersHtml = renderToStaticMarkup(
      createElement(ManpowerIdCardSheet, {
        project,
        projectId: 'proj-1',
        members,
        config: {
          roundedCorners: false,
          backBriefDetails: longNotice,
          backAuthorizedBy: 'Engr. Cruz',
          backAuthorizedTitle: 'Project Manager',
          backAuthorizedSignatureUrl: 'data:image/png;base64,ZmFrZQ==',
        },
        sizePreset: 'custom',
        customWidthMm: 70,
        customHeightMm: 100,
        printLayout: 'fold_side_by_side',
      })
    );
    expect(squareCornersHtml).toContain('width:70mm;height:100mm');
    expect(squareCornersHtml).toContain('rounded-none');
    expect(squareCornersHtml).not.toContain('rounded-[2.5mm]');
    expect(squareCornersHtml).not.toContain('line-clamp-4');
    expect(squareCornersHtml).toContain(longNotice);
    expect(squareCornersHtml).toContain('Foldable Layout');
    // Portrait layout places ID NO. below the name & renders 1-item-per-row back metadata + signatory signature
    expect(squareCornersHtml).toContain('portrait-id-number');
    expect(squareCornersHtml).toContain('ID NO. GSL-001');
    expect(squareCornersHtml).toContain('Blood Type: ');
    expect(squareCornersHtml).toContain('data:image/png;base64,ZmFrZQ==');
    expect(squareCornersHtml).toContain('Project Manager');
  });

  it('serves unauthenticated public verification data for valid, expired, and inactive worker IDs without leaking wage rates', async () => {
    const db = createTestD1();
    const app = createWorkerApp({ edgeCache: null });
    const env: Env = {
      DB: db,
      IMAGES_BUCKET: {
        list: async () => ({ objects: [], truncated: false }),
        delete: async () => {},
      } as unknown as R2Bucket,
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'OwnerPassword123',
    };

    const call = (
      path: string,
      method = 'GET',
      body?: unknown,
      cookie?: string
    ) =>
      app.request(
        path,
        {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            'Content-Type': 'application/json',
          },
          ...(body && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
        },
        env
      );

    const loginRes = await call('/api/auth/login', 'POST', {
      username: 'owner',
      password: 'OwnerPassword123',
    });
    const cookie = loginRes.headers.get('set-cookie')!.split(';')[0];

    const state = createCleanBaselineProject();
    state.manpowerRoster = [
      {
        id: 'w-valid',
        name: 'Valid Worker',
        category: 'civil_works',
        position: 'Mason',
        dailyRatePhp: 888,
        active: true,
        employeeIdNo: 'GSL-10',
        idExpirationDate: '2099-12-31',
        emergencyContactPhone: '09999999999',
        address: 'Private Street 123',
      },
      {
        id: 'w-expired',
        name: 'Expired Worker',
        category: 'civil_works',
        position: 'Laborer',
        dailyRatePhp: 650,
        active: true,
        employeeIdNo: 'GSL-11',
        idExpirationDate: '2020-01-01',
      },
      {
        id: 'w-inactive',
        name: 'Inactive Worker',
        category: 'hauler',
        position: 'Horse Hauler',
        dailyRatePhp: 0,
        active: false,
        employeeIdNo: 'GSL-12',
      },
    ];

    const created = await call(
      '/api/admin/projects',
      'POST',
      { id: 'proj-verify', state },
      cookie
    );
    expect(created.status).toBe(201);

    const validRes = await call('/api/public/verify-id/proj-verify/w-valid');
    expect(validRes.status).toBe(200);
    const validText = await validRes.text();
    const validJson = JSON.parse(validText).verification;
    expect(validJson.valid).toBe(true);
    expect(validJson.status).toBe('valid');
    expect(validJson.name).toBe('Valid Worker');
    expect(validJson.employeeIdNo).toBe('GSL-10');
    expect(validText).not.toContain('888');
    expect(validText).not.toContain('09999999999');
    expect(validText).not.toContain('Private Street 123');

    const expiredRes = await call('/api/public/verify-id/proj-verify/w-expired');
    expect(expiredRes.status).toBe(200);
    expect((await expiredRes.json()).verification.status).toBe('expired');

    const inactiveRes = await call(
      '/api/public/verify-id/proj-verify/GSL-12'
    );
    expect(inactiveRes.status).toBe(200);
    expect((await inactiveRes.json()).verification.status).toBe('inactive');

    const missingRes = await call('/api/public/verify-id/proj-verify/unknown');
    expect(missingRes.status).toBe(404);
  });
});
