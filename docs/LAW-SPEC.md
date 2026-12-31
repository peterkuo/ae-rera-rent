# LAW-SPEC: Dubai RERA Rental Increase Cap (Decree No. 43 of 2013 — 0% to 20% Slabs) (`ae-rera-rent`)

## 1. Metadata & Effective Window
- **App Slug**: `ae-rera-rent`
- **Jurisdiction**: United Arab Emirates — Dubai (AE — Dubai Land Department / RERA)
- **Statute / Scheme**: Dubai Decree No. 43 of 2013 — Maximum Annual Rent Increase Slabs Based on Percentage Below RERA Smart Rental Index Average (0% <= 10% Below; 5% 11–20%; 10% 21–30%; 15% 31–40%; 20% > 40% Below) & 90-Day Notice Rule
- **Active Law Window**: `2013-12-21` to `2026-12-31`
- **Review Due (`reviewDue`)**: `2027-01-15`
- **Currency & Rounding**: AED; rounded half-up to 2 decimal places (`r2`).
- **R0 Status**: `R0-VERIFIED`

## 2. Official Primary Sources
| ID | Authority | Document / Page | Official URL |
|---|---|---|---|
| S1 | Dubai Land Department (DLD / RERA) | Smart Rental Index & Decree No. 43 of 2013 Rent Increase Slabs (0% / 5% / 10% / 15% / 20%) | https://dubailand.gov.ae/en/eservices/rental-index/rental-index/ |
| S2 | Government of Dubai Legal Affairs Department | Decree No. 43 of 2013 Determining Rent Increase for Real Property in the Emirate of Dubai & Law No. 33 of 2008 (90-Day Renewal Notice) | https://dlp.dubai.gov.ae/ |

## 3. Statutory Parameters, Rules & Exact Formula

### 3.1 Input Fields & Cross-Field Guards
| Field | Type | Range / Enum | Default | Guard / Validation Rule |
|---|---|---|---|---|
| `currentAnnualRentAed` | number | `> 0` | `80000` | Tenant's current annual Ejari rent in AED. |
| `reraAverageRentAed` | number | `> 0` | `100000` | RERA Rental Index average market rent for comparable unit in AED. |
| `noticeDaysBeforeExpiry` | integer | `>= 0` | `90` | Days before contract expiry landlord sent written increase notice (`< 90` -> `0%` increase allowed). |

### 3.2 Core Statutory Constants (Decree No. 43 of 2013, S1, S2)
- Let `gapPct = ((reraAverageRentAed - currentAnnualRentAed) / reraAverageRentAed) * 100`.
- If `noticeDaysBeforeExpiry < 90`: max increase = **`0%`**.
- Otherwise:
  - `gapPct <= 10%`: **`0%`**
  - `10% < gapPct <= 20%`: **`5%`**
  - `20% < gapPct <= 30%`: **`10%`**
  - `30% < gapPct <= 40%`: **`15%`**
  - `gapPct > 40%`: **`20%`**

### 3.3 Exact Calculation Algorithm
```text
gapPct = ((reraAverageRentAed - currentAnnualRentAed) / reraAverageRentAed) * 100
if noticeDaysBeforeExpiry < 90 or gapPct <= 10:
  maxIncreasePct = 0
elif gapPct <= 20:
  maxIncreasePct = 5
elif gapPct <= 30:
  maxIncreasePct = 10
elif gapPct <= 40:
  maxIncreasePct = 15
else:
  maxIncreasePct = 20
maxIncreaseAed = round2(currentAnnualRentAed * (maxIncreasePct / 100))
maxNewRentAed = round2(currentAnnualRentAed + maxIncreaseAed)
```

## 4. Independent Ground-Truth Spot Checks (5 Cases)
1. **Case 1 (10% below market: AED 90,000 vs AED 100,000 -> 0% increase, max new rent AED 90,000)**: `currentAnnualRentAed=90000, reraAverageRentAed=100000, noticeDaysBeforeExpiry=90, maxIncreasePct=0, maxNewRentAed=90000` (S1).
2. **Case 2 (15% below market: AED 85,000 vs AED 100,000 -> 5% = AED 4,250, max new rent AED 89,250)**: `currentAnnualRentAed=85000, reraAverageRentAed=100000, noticeDaysBeforeExpiry=90, maxIncreasePct=5, maxIncreaseAed=4250, maxNewRentAed=89250` (S1).
3. **Case 3 (25% below market: AED 75,000 vs AED 100,000 -> 10% = AED 7,500, max new rent AED 82,500)**: `currentAnnualRentAed=75000, reraAverageRentAed=100000, noticeDaysBeforeExpiry=90, maxIncreasePct=10, maxNewRentAed=82500` (S1).
4. **Case 4 (45% below market: AED 55,000 vs AED 100,000 -> 20% cap = AED 11,000, max new rent AED 66,000)**: `currentAnnualRentAed=55000, reraAverageRentAed=100000, noticeDaysBeforeExpiry=90, maxIncreasePct=20, maxNewRentAed=66000` (S1).
5. **Case 5 (Late notice 60 days < 90 days even when 35% below market -> 0% legal increase)**: `currentAnnualRentAed=65000, reraAverageRentAed=100000, noticeDaysBeforeExpiry=60, maxIncreasePct=0, maxNewRentAed=65000` (S2).

## 5. Uncertainties & Open Questions
- None.

## 6. Change Verification Gate Log
| Date | Verified By | Status | Summary | Sources Checked |
|---|---|---|---|---|
| 2026-12-31 | codex-law-backfill | `verified-enacted-in-force` | Verified Dubai RERA Decree No. 43/2013 rent increase slabs (0%/5%/10%/15%/20%) and 90-day notice rule across 5 independent spot checks before runtime audit. | S1, S2 |
| 2026-12-31 | R0 Auditor P2-T4-B2 AE-ES | `verified-enacted-in-force` | MATCH (LOW): calc.js matches Decree No. 43/2013 slabs (0%-20%) and 90-day notice rule across all 5 spot checks. | S1, S2 |
