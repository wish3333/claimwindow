/* ClaimWindow — US FBA fulfillment fee data, 2026.
 * Single source of truth for the fee calculator. Every figure below was read
 * from the sources listed in `sources` and cross-checked against at least two
 * independent copies of Amazon's published rate card on 2026-12-03.
 *
 * Units: USD per unit. Weights in ounces.
 * The non-peak card took effect 2026-01-15. The peak card replaces it from
 * 2026-10-15 to 2027-01-14. Neither card prints the fuel surcharge.
 */
(function (root) {
  'use strict';
  var CW = (root.CW = root.CW || {});

  CW.fees2026 = {
    version: '2026.12.03',
    lastVerified: '2026-12-03',
    currency: 'USD',
    cardEffective: '2026-01-15',

    // Fuel and logistics-related surcharge, applied to the fulfillment fee.
    surcharge: {
      US: { rate: 0.035, since: '2026-04-17', currency: 'USD' },
      CA: { rate: 0.035, since: '2026-04-17', currency: 'CAD' },
      EU: { rate: 0.015, since: '2026-04-17', currency: 'EUR' }
    },

    peakWindow: { start: '2026-10-15', end: '2027-01-14' },

    priceBands: [
      { id: 'low', label: 'Under $10', hint: 'Low-Price FBA band' },
      { id: 'mid', label: '$10 to $50', hint: 'Both ends included' },
      { id: 'high', label: 'Over $50', hint: 'Strictly above $50' }
    ],

    referral: {
      defaultPct: 15,
      minFee: 0.30,
      note: 'Most categories are 15%. Some are 8% (for example consumer electronics) and a few have their own tiers. Amazon normally charges a minimum referral fee of $0.30 per unit; category minimums can differ.'
    },

    /* Size tiers, non-apparel and non-dangerous goods.
     * Small standard is billed on unit weight; large standard on the greater
     * of unit weight and dimensional weight (L x W x H / 139, inches). */
    tiers: {
      smallStandard: {
        label: 'Small standard (up to 1 lb, 15 x 12 x 0.75 in)',
        maxOz: 16,
        usesDimWeight: false
      },
      largeStandard: {
        label: 'Large standard (up to 20 lb, 18 x 14 x 8 in)',
        maxOz: 320,
        usesDimWeight: true
      }
    },

    // Rows are inclusive upper bounds in ounces, mirroring the rate card.
    nonpeak: {
      overThreeLb: { low: 6.15, mid: 6.97, high: 7.23 },
      smallStandard: [
        { maxOz: 2, low: 2.43, mid: 3.32, high: 3.58 },
        { maxOz: 4, low: 2.49, mid: 3.42, high: 3.68 },
        { maxOz: 6, low: 2.56, mid: 3.45, high: 3.71 },
        { maxOz: 8, low: 2.66, mid: 3.54, high: 3.80 },
        { maxOz: 10, low: 2.77, mid: 3.68, high: 3.94 },
        { maxOz: 12, low: 2.82, mid: 3.78, high: 4.04 },
        { maxOz: 14, low: 2.92, mid: 3.91, high: 4.17 },
        { maxOz: 16, low: 2.95, mid: 3.96, high: 4.22 }
      ],
      largeStandard: [
        { maxOz: 4, low: 2.91, mid: 3.73, high: 3.99 },
        { maxOz: 8, low: 3.13, mid: 3.95, high: 4.21 },
        { maxOz: 12, low: 3.38, mid: 4.20, high: 4.46 },
        { maxOz: 16, low: 3.78, mid: 4.60, high: 4.86 },
        { maxOz: 20, low: 4.22, mid: 5.04, high: 5.30 },
        { maxOz: 24, low: 4.60, mid: 5.42, high: 5.68 },
        { maxOz: 28, low: 4.75, mid: 5.57, high: 5.83 },
        { maxOz: 32, low: 5.00, mid: 5.82, high: 6.08 },
        { maxOz: 36, low: 5.10, mid: 5.92, high: 6.18 },
        { maxOz: 40, low: 5.28, mid: 6.10, high: 6.36 },
        { maxOz: 44, low: 5.44, mid: 6.26, high: 6.52 },
        { maxOz: 48, low: 5.85, mid: 6.67, high: 6.93 }
      ]
    },

    peak: {
      overThreeLb: { low: 6.69, mid: 7.51, high: 7.77 },
      smallStandard: [
        { maxOz: 2, low: 2.62, mid: 3.51, high: 3.77 },
        { maxOz: 4, low: 2.68, mid: 3.61, high: 3.87 },
        { maxOz: 6, low: 2.76, mid: 3.65, high: 3.91 },
        { maxOz: 8, low: 2.86, mid: 3.74, high: 4.00 },
        { maxOz: 10, low: 2.98, mid: 3.89, high: 4.15 },
        { maxOz: 12, low: 3.03, mid: 3.99, high: 4.25 },
        { maxOz: 14, low: 3.14, mid: 4.13, high: 4.39 },
        { maxOz: 16, low: 3.17, mid: 4.18, high: 4.44 }
      ],
      largeStandard: [
        { maxOz: 4, low: 3.15, mid: 3.97, high: 4.23 },
        { maxOz: 8, low: 3.39, mid: 4.21, high: 4.47 },
        { maxOz: 12, low: 3.66, mid: 4.48, high: 4.74 },
        { maxOz: 16, low: 4.07, mid: 4.89, high: 5.15 },
        { maxOz: 20, low: 4.52, mid: 5.34, high: 5.60 },
        { maxOz: 24, low: 4.91, mid: 5.73, high: 5.99 },
        { maxOz: 28, low: 5.07, mid: 5.89, high: 6.15 },
        { maxOz: 32, low: 5.33, mid: 6.15, high: 6.41 },
        { maxOz: 36, low: 5.47, mid: 6.29, high: 6.55 },
        { maxOz: 40, low: 5.67, mid: 6.49, high: 6.75 },
        { maxOz: 44, low: 5.84, mid: 6.66, high: 6.92 },
        { maxOz: 48, low: 6.26, mid: 7.08, high: 7.34 }
      ]
    },

    /* Large standard above 3 lb: the "3+ to 20 lb" base fee plus 8 cents for
     * every 4 oz (or part of one) above the first 3 lb. The base sits above the
     * 3 lb row, so a 3.1 lb unit jumps from $6.67 to $7.05 — that is what the
     * card says, and it is why forecasting from the 3 lb row understates.
     * Checked against Amazon's own worked rows: 4.03 lb = $7.37 printed,
     * $7.63 with the surcharge. */
    overThreeLb: {
      fromOz: 48,
      stepOz: 4,
      perStep: 0.08
    },

    sources: [
      {
        label: 'Amazon Selling Partners — 2026 US Referral and FBA fee updates',
        url: 'https://sellingpartners.aboutamazon.com/update-to-u-s-referral-and-fulfillment-by-amazon-fees-for-2026',
        date: '2025-10-15'
      },
      {
        label: 'Amazon Seller Forums — holiday peak fees, October 15, 2026 to January 14, 2027',
        url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/3e31fbb7-04e0-4ed4-873e-f74b1052e2ff',
        date: '2026-07-07'
      },
      {
        label: 'Amazon Seller Forums — 3.5% fuel and logistics surcharge (US and CA)',
        url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/7cbc0233-ee5b-4359-978a-dee7cad5c6f4',
        date: '2026-04-02'
      },
      {
        label: 'Amazon Global Selling — 1.5% surcharge in Europe from April 17, 2026',
        url: 'https://gs.amazon.com.tw/news/us-eu-fba-fuel-surcharge-260407',
        date: '2026-04-07'
      },
      {
        label: 'CountFees — 2026 US rate card, non-peak and peak, with the surcharge column',
        url: 'https://countfees.com/fba-fees/',
        date: '2026-10-18'
      },
      {
        label: 'SellerUtility — peak vs non-peak, surcharge worked per unit',
        url: 'https://www.sellerutility.com/resources/amazon-fba-fees-2026',
        date: '2026-10-02'
      },
      {
        label: 'Zonguru — 2026 US rate table, non-peak and peak',
        url: 'https://www.zonguru.com/blog/selling-on-amazon-fees',
        date: '2026-10-22'
      }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
