/* ClaimWindow — FBA reimbursement recovery services and their fees.
 * Read from each provider's own pages on 2026-12-03. Where a provider's own
 * pages disagree with each other, the disagreement is recorded rather than
 * smoothed over, because it changes what a seller would pay.
 */
(function (root) {
  'use strict';
  var CW = (root.CW = root.CW || {});

  CW.recoveryServices = {
    lastVerified: '2026-12-03',
    note: 'Commission is a share of what Amazon actually pays you, billed after the payout. None of these services can guarantee an approval: Amazon decides every claim.',
    services: [
      {
        id: 'diy',
        name: 'You, in Seller Central',
        rate: 0,
        cap: null,
        model: 'No commission',
        detail: 'File the claims yourself from the windows above. You keep 100% of what Amazon pays.',
        source: null
      },
      {
        id: 'refunzo',
        name: 'Refunzo',
        rate: 0.15,
        cap: 5000,
        capScope: 'per account',
        model: '15%, capped at $5,000 per account',
        detail: 'Free reconciliation report; managed filing is optional and charged only after Amazon pays.',
        source: 'https://www.refunzo.com/terms/'
      },
      {
        id: 'getida',
        name: 'GETIDA',
        rate: 0.25,
        cap: null,
        freeAllowance: 400,
        model: '25%, no published cap, first $400 free for new accounts',
        detail: 'Fully managed, reviews up to 18 months of transactions, invoices monthly.',
        source: 'https://www.refunzo.com/blog/how-fba-reimbursement-companies-charge-commissions/'
      },
      {
        id: 'helium10',
        name: 'Helium 10 Managed Refund Service',
        rate: 0.15,
        cap: null,
        altRate: 0.10,
        model: '15% on Platinum, 10% on Diamond (plan required)',
        detail: 'Included with a paid plan. Helium 10\u2019s own service page still quotes 18% on Platinum and 15% on Diamond, so confirm the rate in the account before activating.',
        planNote: 'A plan is required: Platinum $129/month, Diamond $359/month.',
        source: 'https://www.helium10.com/tools/operations/managed-refund-service/'
      },
      {
        id: 'trueops',
        name: 'TrueOps',
        rate: 0.10,
        cap: null,
        model: '10% of reimbursements won, small platform minimum',
        detail: 'Free scan, card required before filing. Published rate checked 2026-10-28.',
        source: 'https://aisellerindex.com/guides/best-amazon-fba-reimbursement-services/'
      }
    ],
    sources: [
      { label: 'Refunzo \u2014 fees and terms', url: 'https://www.refunzo.com/terms/', date: '2026-09' },
      { label: 'Refunzo \u2014 commission rates across providers', url: 'https://www.refunzo.com/blog/amazon-fba-reimbursement-commission-rates/', date: '2026-10-14' },
      { label: 'Helium 10 \u2014 Managed Refund Service FAQ', url: 'https://www.helium10.com/tools/operations/managed-refund-service/', date: '2026-12-03' },
      { label: 'AI Seller Index \u2014 provider fees checked to 2026-11-25', url: 'https://aisellerindex.com/guides/best-amazon-fba-reimbursement-services/', date: '2026-11-25' }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
