/* ClaimWindow — FBA reimbursement claim windows (US), as read on 2026-12-03.
 * Each case carries its own anchors, sources and confidence, because Amazon's
 * rules do not share one clock: some windows open late, some close early, and
 * one of them (missing from inbound) is currently described two ways by
 * Amazon's own pages. Where colleagues disagree, the tool says so instead of
 * hiding it behind a single number.
 *
 * Day offsets are counted from the case's start date (day 0).
 */
(function (root) {
  'use strict';
  var CW = (root.CW = root.CW || {});

  CW.claimWindows = {
    lastVerified: '2026-12-03',

    cases: [
      {
        id: 'inbound',
        label: 'Missing from inbound shipment',
        short: 'Units you shipped to Amazon that never made it into your inventory',
        startLabel: 'Date Amazon received the shipment',
        startHint: 'The receive date on the shipment, not the day you created it or the day you noticed the shortage.',
        openDay: 14,
        closeDay: 30,
        openNote: 'The 14-day wait is still required so the fulfillment center can finish receiving.',
        closeNote: 'Filed through the shipment\u2019s Contents tab. The one-month transition that let older shipments go through the Help page ended on 2026-10-23.',
        confidence: 'announcement',
        confidenceLabel: 'Amazon announcement, reported by three trade sources',
        where: 'Seller Central \u2192 Inventory \u2192 Shipments \u2192 Track shipment \u2192 Contents tab',
        caveat: 'Amazon\u2019s FBA inventory reimbursement policy page still shows nine months for shipment-to-Amazon claims, and Amazon Selling Partner Support told a seller on 2026-11-23 that 60 days applies and the 30-day pages would be corrected. No page we read contradicts filing inside 30 days, so this tool uses 30. If your shipment is between day 31 and day 60, open Seller Central and check before you write it off: the later date may still be accepted.',
        altWindows: [
          { days: 60, label: '60 days', note: 'Selling Partner Support reply reported on 2026-11-23' },
          { months: 9, label: '9 months', note: 'Older reimbursement policy wording, still published' }
        ],
        evidence: 'Shipment ID, proof of ownership (supplier invoice), proof of delivery or tracking IDs. One claim per shipment.',
        steps: [
          'Compare shipped, received and reconciled units in the Contents tab as soon as receiving closes.',
          'Check the shipping plan was right: a unit you never put in the plan is not a missing unit.',
          'Open the claim from day 14, with the invoice, packing list and proof of delivery attached.',
          'File before day 27 if you can. Do not plan to file on day 30.'
        ],
        sources: [
          { label: 'SellerKit \u2014 60 to 30 days, effective 2026-09-23', url: 'https://sellerkit.me/fba-updates/fba-missing-inbound-claim-window-30-days-september-23-2026', date: '2026-09-23' },
          { label: 'SellersNest \u2014 the 30-day rule and the day 14/21/27 routine', url: 'https://sellersnest.com/blog/amazon-fba-missing-inbound-claim-window-2026/', date: '2026-10-16' },
          { label: 'Unilytic \u2014 Amazon\u2019s pages disagree (30, 60, 9 months)', url: 'https://unilytic.in/policies/amazon-fba-inbound-shipment-discrepancies-india/', date: '2026-11-02' }
        ]
      },
      {
        id: 'fc',
        label: 'Lost or damaged in a fulfillment center',
        short: 'Units Amazon reports lost or damaged while sitting in its warehouse',
        startLabel: 'Date the unit was reported lost or damaged',
        startHint: 'The date shown in the Inventory Defect and Reimbursement portal or the Inventory Ledger.',
        openDay: 0,
        closeDay: 60,
        openNote: 'You can file as soon as the unit is reported.',
        closeNote: 'Amazon reimburses most of these automatically since 2024-11-01; a manual claim is for the ones it missed.',
        confidence: 'policy',
        confidenceLabel: 'Amazon reimbursement policy and announcement',
        where: 'Seller Central \u2192 Inventory \u2192 Inventory Defect and Reimbursement portal',
        caveat: 'If Amazon already reimbursed the unit, a second claim will be declined. Check the Reimbursements report first.',
        evidence: 'FNSKU for a lost unit, transaction item ID for a damaged one.',
        steps: [
          'Filter the portal for unreimbursed lost and damaged units.',
          'Confirm the unit was not already paid in the Reimbursements report.',
          'File with the FNSKU or transaction item ID before day 60.',
          'If the amount looks low, check the sourcing cost on file (see the reimbursement estimator).'
        ],
        sources: [
          { label: 'Amazon Seller Forums \u2014 claim windows and automatic reimbursement', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/81c3235d-4c44-47ba-96c5-883cecab3244', date: '2024-07-24' },
          { label: 'Crazy Vendor \u2014 claim windows read from Seller Central', url: 'https://crazyvendor.io/blog/amazon-fba-reimbursement-guide/', date: '2026-11-05' }
        ]
      },
      {
        id: 'returns',
        label: 'Customer return not returned',
        short: 'Refunded to the customer, but the unit never came back',
        startLabel: 'Date of the customer refund or replacement',
        startHint: 'The refund date on the order, not the order date.',
        openDay: 60,
        closeDay: 120,
        openNote: 'You cannot file before day 60: the customer still has time to send the unit back.',
        closeNote: 'The window is 60 days long and opens late, which is why monthly reconciliation catches it.',
        confidence: 'policy',
        confidenceLabel: 'Amazon reimbursement policy',
        where: 'Seller Central \u2192 Inventory \u2192 Inventory Defect and Reimbursement portal \u2192 Customer returns',
        caveat: 'Amazon usually charges the customer and reimburses you automatically when a return never arrives. File only for the cases it missed, and only inside the day 60 to 120 window.',
        evidence: 'Customer order ID.',
        steps: [
          'List refunds from 60 to 120 days ago that still show no unit back in inventory.',
          'Check the Reimbursements report for an automatic credit first.',
          'File one claim per order, inside the window.',
          'A holiday refund from late November opens its window in late January. Plan for it.'
        ],
        sources: [
          { label: 'Amazon Seller Forums \u2014 60 to 120 days after the refund', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/81c3235d-4c44-47ba-96c5-883cecab3244', date: '2024-07-24' },
          { label: 'Novadata \u2014 claim calendar for holiday returns', url: 'https://novadata.io/resources/blog/amazon-reimbursement-guide', date: '2026-11-30' }
        ]
      },
      {
        id: 'removal-lost',
        label: 'Removal lost in transit',
        short: 'Inventory sent back to you that never arrived',
        startLabel: 'Date the removal order was created',
        startHint: 'The creation date of the removal order, not the day it shipped.',
        openDay: 15,
        closeDay: 75,
        openNote: 'Fifteen days are counted from the last confirmed movement; on most orders that is the creation date.',
        closeNote: '75 days from the shipment creation date. Removal claims are never reimbursed automatically, so nothing happens unless you file.',
        confidence: 'policy',
        confidenceLabel: 'Amazon reimbursement policy',
        where: 'Seller Central \u2192 Inventory \u2192 Removal order details',
        caveat: 'If the 15 days are counted from a later movement date, your opening date moves with it. The closing date does not.',
        evidence: 'Removal order ID, photos of the units, labels and boxes.',
        steps: [
          'Check the carrier tracking number before assuming a loss.',
          'File from day 15, with photos and the removal order ID.',
          'File before day 75 from creation. This window closes quietly.'
        ],
        sources: [
          { label: 'Amazon Seller Forums \u2014 15 to 75 days from creation', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/81c3235d-4c44-47ba-96c5-883cecab3244', date: '2024-07-24' }
        ]
      },
      {
        id: 'removal-damaged',
        label: 'Removal damaged or graded wrong',
        short: 'Units that came back damaged, or in the wrong condition grade',
        startLabel: 'Date the removal was delivered to you',
        startHint: 'The delivery date at your return address.',
        openDay: 0,
        closeDay: 60,
        openNote: 'Photograph the carton and the units before you unpack them fully.',
        closeNote: '60 days from delivery.',
        confidence: 'policy',
        confidenceLabel: 'Amazon reimbursement policy',
        where: 'Seller Central \u2192 Inventory \u2192 Removal order details',
        caveat: 'Grading disputes need the photos taken at delivery. A claim without them is usually declined.',
        evidence: 'Removal order ID, photos of units, labels and boxes.',
        steps: [
          'Photograph the sealed carton with its label, then the damage inside.',
          'File within 60 days of delivery.',
          'Describe the grade you expected and the grade you received.'
        ],
        sources: [
          { label: 'Amazon Seller Forums \u2014 within 60 days of delivery', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/81c3235d-4c44-47ba-96c5-883cecab3244', date: '2024-07-24' }
        ]
      },
      {
        id: 'fee-error',
        label: 'FBA fee charged in error',
        short: 'Wrong size tier, wrong weight, or a fee charged twice',
        startLabel: 'Date the fee was charged',
        startHint: 'Each charge has its own clock. The oldest charges expire first.',
        openDay: 0,
        closeDay: 90,
        openNote: 'Remeasure first if the size tier is wrong; that fixes future fees.',
        closeNote: 'Itemized fee errors: 90 days from the charge. Non-itemized errors such as removal and prep fees: 18 months.',
        confidence: 'policy',
        confidenceLabel: 'Amazon guide to disputing incorrect charges',
        where: 'Seller Central \u2192 Help \u2192 Contact Us \u2192 Shipping & FBA \u2192 FBA Issue \u2192 Fees charged in error',
        caveat: 'One claim per fee charge, and for referral fees Amazon\u2019s decision is final. Get the numbers right the first time. A remeasurement corrects future fees but does not refund what you already paid.',
        evidence: 'ASIN, FNSKU, order IDs and charge dates, the fee charged and the fee expected, shipment IDs, measurements and photos, the FBA Fee Preview row.',
        variants: [
          { id: 'itemized', label: 'Itemized (weight, dimensions, storage, returns)', closeDay: 90, closeLabel: '90 days from the charge' },
          { id: 'nonitemized', label: 'Non-itemized (removal, destroy, prep and labelling)', closeMonths: 18, closeLabel: '18 months from the charge' }
        ],
        steps: [
          'Pull the settlement report and fee preview for the period.',
          'Compare the charged fee against the fee your measured unit should pay.',
          'A remeasurement fixes the record going forward; the refund is a separate request.',
          'File the claim for the charges already taken, oldest first.'
        ],
        sources: [
          { label: 'Amazon Seller Forums \u2014 90 days itemized, 18 months non-itemized', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/ce0bea71-dd81-4a08-808a-893ecc1572dd', date: '2026-04-17' },
          { label: 'Leviathan Sellers \u2014 which fee falls under which limit', url: 'https://www.leviathansellers.com/blog/amazon-fba-fee-overcharge', date: '2026-11-07' }
        ]
      },
      {
        id: 'valuation',
        label: 'Disagree with a reimbursement amount',
        short: 'Amazon paid, but valued the unit below what it cost you',
        startLabel: 'Date Amazon issued the reimbursement',
        startHint: 'The date on the reimbursement, not the date of the original loss.',
        openDay: 0,
        closeDay: 60,
        openNote: 'Read Amazon\u2019s valuation first: sourcing cost before a customer order, the refund value after one.',
        closeNote: '60 days after Amazon issued the reimbursement.',
        confidence: 'policy',
        confidenceLabel: 'Amazon reimbursement policy',
        where: 'Seller Central \u2192 Help \u2192 Contact Us',
        caveat: 'The most common cause is a missing or low sourcing cost. Fix the cost on the Manage Your Sourcing Cost page before disputing the same unit again.',
        evidence: 'Supplier invoice, the reimbursed amount, the sourcing cost on file, and the unit details.',
        steps: [
          'Check what sourcing cost Amazon used for the unit.',
          'Upload the supplier invoice on the Manage Your Sourcing Cost page if it is missing.',
          'If the decision stands, dispute within 60 days of the reimbursement.',
          'Remember the $5,000 per-unit cap: above it, insurance is the only cover.'
        ],
        sources: [
          { label: 'Amazon FBA inventory reimbursement policy (sourcing cost, $5,000 cap, 60-day dispute)', url: 'https://m.media-amazon.com/images/G/01/rainier/help./Redlined_FBA_Reimbursement_policy_US.pdf', date: '2025-03-31' },
          { label: 'Amazon Seller Forums \u2014 sourcing cost from 2025-03-31', url: 'https://sellercentral.amazon.com/seller-forums/discussions/t/da761b17-58cc-4734-98d2-5608e1d11419', date: '2024-12-18' }
        ]
      }
    ],

    policyFacts: {
      costBasis: {
        effective: '2025-03-31',
        summary: 'Before a customer order (inbound, warehouse, removal claims) Amazon pays your sourcing cost: what you paid a manufacturer, wholesaler or reseller, or what it cost you to produce. Shipping, handling and customs duties are excluded. After a customer order (return claims) it pays the refund or replacement value minus applicable fees.',
        cap: 5000,
        where: 'Seller Central \u2192 Inventory Defect and Reimbursement portal \u2192 Manage Your Sourcing Cost',
        source: 'https://sellercentral.amazon.com/seller-forums/discussions/t/da761b17-58cc-4734-98d2-5608e1d11419'
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
