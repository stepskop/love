import { taxTemplates } from './tax-templates';
import type { TaxSetup } from './taxes';

/** Where a number comes from. `docs/taxes.md` lists the same sources. */
export interface TaxSource {
  name: string;
  url: string;
}

/** One number of a preset in plain words. */
export interface ExplainedNumber {
  /** As it is shown: "9 661 Kč" or "15% and 23%" */
  number: string;
  name: string;
  why: string;
  source: TaxSource;
}

/** A setup that comes with Love, with an explanation. It is only text: the calculation is in the template. */
export interface TaxPreset {
  id: keyof typeof taxTemplates;
  template: Omit<TaxSetup, 'id'>;
  /** To choose between presets. */
  short: string;
  who: string;
  numbers: ExplainedNumber[];
  leavesOut: string;
}

const FS = 'https://financnisprava.gov.cz/cs/';
const sources = {
  flat: { name: 'Finanční správa, paušální daň', url: `${FS}dane/dane/dan-z-prijmu/pausalni-dan/obecne-informace` },
  flatPayments: {
    name: 'Finanční správa, payments for 2027',
    url: `${FS}financni-sprava/media-a-verejnost/tiskove-zpravy-gfr/tiskove-zpravy-2026/pausalni-dan-2027-nove-zalohy-a-moznost-eet-off`,
  },
  selfEmployed: { name: 'Finanční správa, self-employed', url: `${FS}dane/dane/dan-z-prijmu/fyzicke-osoby/podnikatel-osvc` },
  higherRate: { name: 'Podnikatel.cz, the 23% rate in 2027', url: 'https://www.podnikatel.cz/clanky/od-jake-vyse-mzdy-a-prijmu-se-bude-v-roce-2027-platit-23-sazba-dane-z-prijmu/' },
  social: { name: 'ČSSZ, numbers for 2027', url: 'https://www.cssz.gov.cz/web/cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-v-roce-2027' },
  socialRates: { name: 'ČSSZ, rates', url: 'https://www.cssz.gov.cz/vyse-a-sazba' },
  health: { name: 'VZP, payments in 2027', url: 'https://www.vzp.cz/o-nas/tiskove-centrum/otazky-tydne/platby-zdravotniho-pojisteni-v-roce-2027' },
  pay: { name: 'Finance.cz, pay in 2027', url: 'https://www.finance.cz/clanky/zdaneni-prace-na-dpp-a-dpc-2027-jak-rust-limitu-vzrostou-a-konec-srazkove-dane-ovlivni-cistou-odmenu/' },
} satisfies Record<string, TaxSource>;

/** Change the texts together with the numbers in `tax-templates.ts`, every January. */
export const taxPresets: TaxPreset[] = [
  {
    id: 'flat',
    template: taxTemplates.flat,
    short: 'For freelancers. One payment a month covers tax and insurance, up to an income limit.',
    who: 'For freelancers with a trade licence who aren’t VAT payers. One payment a month replaces income tax, social and health insurance, and you file no tax return.',
    numbers: [
      {
        number: '9 661 Kč',
        name: 'Monthly payment, band 1',
        why: 'Tax 100 Kč, social insurance 6 073 Kč and health insurance 3 488 Kč. Band 2 is 16 745 Kč and band 3 is 27 139 Kč a month.',
        source: sources.flatPayments,
      },
      {
        number: '1 500 000 Kč',
        name: 'Yearly income limit',
        why: 'For band 1, if at least 75% of your income has 60% or 80% tax expenses, like most trades. Otherwise it is 1 000 000 Kč, and 2 000 000 Kč if at least 75% has 80% tax expenses.',
        source: sources.flat,
      },
      { number: '20th', name: 'Day of payment', why: 'Every month. On a weekend or holiday, it is the next working day.', source: sources.flatPayments },
    ],
    leavesOut: 'What happens after you go over the limit: you then pay a higher band, or file a normal tax return.',
  },
  {
    id: 'expenses',
    template: taxTemplates.expenses,
    short: 'For freelancers. A fixed share of income counts as tax expenses, and you pay tax from the rest.',
    who: 'For freelancers who don’t want to keep receipts. A fixed share of your income counts as tax expenses, whatever you add under Expenses, and you pay tax and insurance from the rest, your profit.',
    numbers: [
      {
        number: '60%',
        name: 'Tax expenses, a share of income',
        why: 'For most trades, up to 1 200 000 Kč of tax expenses a year. Other work has its own share: 80% for crafts and farming, 40% for other independent work, and 30% for renting out business property.',
        source: sources.selfEmployed,
      },
      { number: '15% and 23%', name: 'Income tax', why: '15% of profit, and 23% of the part above 1 859 868 Kč a year, which is 36 average wages.', source: sources.higherRate },
      { number: '30 840 Kč', name: 'Taxpayer credit', why: 'Everyone takes this off their income tax each year.', source: sources.selfEmployed },
      { number: '29.2%', name: 'Social insurance', why: 'Counted from 55% of profit. At least 5 281 Kč a month.', source: sources.social },
      { number: '13.5%', name: 'Health insurance', why: 'Counted from 50% of profit. At least 3 488 Kč a month.', source: sources.health },
      { number: 'April and May', name: 'When you pay', why: 'Tax in April and insurance in May of the next year.', source: sources.selfEmployed },
    ],
    leavesOut: 'Insurance you pay during the year: Love counts all of it in the next one. Credits for children or a spouse, and lower insurance for new or part-time businesses.',
  },
  {
    id: 'employee',
    template: taxTemplates.employee,
    short: 'You enter your pay before tax, and Love takes off what your employer pays for you.',
    who: 'For a job where you enter your pay before tax. Your employer takes tax and insurance off every month, so you pay nothing yourself.',
    numbers: [
      { number: '15% and 23%', name: 'Income tax', why: '15% of your pay, and 23% of the part above 154 989 Kč a month, which is 3 average wages.', source: sources.higherRate },
      { number: '2 570 Kč', name: 'Taxpayer credit', why: 'Taken off your income tax every month, after you sign the tax declaration at work.', source: sources.pay },
      { number: '7.1%', name: 'Social insurance', why: 'Your part, from your pay before tax.', source: sources.socialRates },
      { number: '4.5%', name: 'Health insurance', why: 'Your part, from your pay before tax.', source: sources.pay },
    ],
    leavesOut: 'Credits for children or a spouse, the higher insurance on very low pay, and the yearly limit on social insurance. What your employer pays on top of your pay isn’t shown.',
  },
];
