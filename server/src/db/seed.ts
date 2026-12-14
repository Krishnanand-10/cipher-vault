import type { DbInstance } from '../types';

const EMPLOYEES = [
  ['EMP-1001', 'Elena Rostova', 'Engineering', 'Principal Security Architect', 'elena.rostova@ciphervault.local', 168000, '2022-03-14'],
  ['EMP-1002', 'Marcus Vance', 'Finance', 'VP of Treasury', 'marcus.vance@ciphervault.local', 154000, '2021-07-01'],
  ['EMP-1003', 'Priya Nair', 'Operations', 'Compliance Lead', 'priya.nair@ciphervault.local', 132000, '2023-01-09'],
  ['EMP-1004', 'Daniel Kim', 'Engineering', 'Staff Cryptography Engineer', 'daniel.kim@ciphervault.local', 162000, '2022-11-21'],
  ['EMP-1005', 'Sofia Alvarez', 'Data', 'Lead Analytics Engineer', 'sofia.alvarez@ciphervault.local', 141000, '2023-06-15'],
  ['EMP-1006', 'Liam OConnor', 'Infrastructure', 'Site Reliability Lead', 'liam.oconnor@ciphervault.local', 148000, '2021-10-04'],
  ['EMP-1007', 'Hannah Chen', 'Legal', 'Privacy Counsel', 'hannah.chen@ciphervault.local', 159000, '2024-02-19'],
  ['EMP-1008', 'Noah Patel', 'Product', 'Security Product Manager', 'noah.patel@ciphervault.local', 145000, '2024-05-06'],
] as const;

const FINANCIAL_TRANSACTIONS = [
  ['TX-2026-0001', 'Operating Treasury', 'Cloud Infrastructure', 18450.75, 'USD', 'settled', '2026-11-02'],
  ['TX-2026-0002', 'Payroll Escrow', 'Executive Payroll', 142300.00, 'USD', 'settled', '2026-11-05'],
  ['TX-2026-0003', 'R&D Reserve', 'HSM Hardware Procurement', 64900.50, 'USD', 'settled', '2026-11-11'],
  ['TX-2026-0004', 'Client Receivables', 'Enterprise License', 95000.00, 'USD', 'settled', '2026-11-18'],
  ['TX-2026-0005', 'Compliance Budget', 'SOC2 Type II Audit', 28750.00, 'USD', 'pending', '2026-11-24'],
  ['TX-2026-0006', 'Operating Treasury', 'Vendor Settlement', 11240.25, 'USD', 'settled', '2026-12-01'],
  ['TX-2026-0007', 'Client Receivables', 'Annual Renewal', 120500.00, 'USD', 'settled', '2026-12-06'],
  ['TX-2026-0008', 'Security Operations', 'Penetration Testing', 34000.00, 'USD', 'review', '2026-12-10'],
] as const;

const INVENTORY_ITEMS = [
  ['SKU-HSM-01', 'FIPS 140-3 Hardware Security Module', 'US-EAST-VAULT', 14, 4850.00, '2026-12-01T09:15:00.000Z'],
  ['SKU-KEY-02', 'FIDO2 USB-C Security Key Pack (10x)', 'US-WEST-HUB', 85, 490.00, '2026-12-03T14:20:00.000Z'],
  ['SKU-NET-03', '100GbE Inline Encryptor Appliance', 'EU-CENTRAL-01', 6, 12400.00, '2026-12-04T11:05:00.000Z'],
  ['SKU-SRV-04', 'Rackmount Encrypted NVMe Array 64TB', 'US-EAST-VAULT', 19, 7320.50, '2026-12-07T16:45:00.000Z'],
  ['SKU-TAP-05', 'LTO-9 WORM Archival Cartridge (20x)', 'US-CENTRAL-02', 42, 1680.00, '2026-12-08T08:30:00.000Z'],
  ['SKU-PWR-06', 'Dual-Feed Redundant PDU 30A', 'EU-CENTRAL-01', 27, 895.00, '2026-12-10T12:00:00.000Z'],
  ['SKU-CAB-07', 'Tamper-Evident Fiber Patch Kit', 'US-WEST-HUB', 110, 145.00, '2026-12-12T10:10:00.000Z'],
  ['SKU-SEN-08', 'Rack Intrusion & Thermal Sensor', 'US-EAST-VAULT', 36, 310.00, '2026-12-13T17:25:00.000Z'],
] as const;

export function seedSampleTables(db: DbInstance): void {
  const insertEmployee = db.prepare(`
    INSERT OR IGNORE INTO employees (employee_code, full_name, department, role, email, salary_usd, hired_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTx = db.prepare(`
    INSERT OR IGNORE INTO financial_transactions (tx_ref, account_name, category, amount_usd, currency, status, tx_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertItem = db.prepare(`
    INSERT OR IGNORE INTO inventory_items (sku, item_name, warehouse, quantity, unit_price_usd, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const runSeed = db.transaction(() => {
    for (const row of EMPLOYEES) {
      insertEmployee.run(...row);
    }
    for (const row of FINANCIAL_TRANSACTIONS) {
      insertTx.run(...row);
    }
    for (const row of INVENTORY_ITEMS) {
      insertItem.run(...row);
    }
  });

  runSeed();
}
