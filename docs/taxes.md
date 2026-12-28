# Czech tax numbers

The templates in `packages/core/src/tax-templates.ts` use the numbers for **2027**, checked on 28 December 2026. They change every January. Love is a planning tool, not tax advice.

The same numbers are explained in the app, with the most important sources, from `packages/core/src/tax-presets.ts`. Change both files together. A test checks that the explanations match the templates.

## Where the numbers come from

| Number | Value | Source |
|---|---|---|
| Average wage, used for the other limits | 51 663 Kč | [ČSSZ, numbers for 2027](https://www.cssz.gov.cz/web/cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-v-roce-2027) |
| Paušální daň, band 1 | 9 661 Kč a month: tax 100, social 6 073, health 3 488 | [Finanční správa, December 2026](https://financnisprava.gov.cz/cs/financni-sprava/media-a-verejnost/tiskove-zpravy-gfr/tiskove-zpravy-2026/pausalni-dan-2027-nove-zalohy-a-moznost-eet-off) |
| Paušální daň, bands 2 and 3 | 16 745 and 27 139 Kč a month | same |
| Due day of paušální daň | the 20th of the month | same |
| Income limits of the bands | see below | [Finanční správa, paušální daň](https://financnisprava.gov.cz/cs/dane/dane/dan-z-prijmu/pausalni-dan/obecne-informace) |
| Expenses as a share of income | 80% up to 1 600 000 Kč, 60% up to 1 200 000 Kč, 40% up to 800 000 Kč, 30% up to 600 000 Kč | [Finanční správa, OSVČ](https://financnisprava.gov.cz/cs/dane/dane/dan-z-prijmu/fyzicke-osoby/podnikatel-osvc) |
| Taxpayer credit | 30 840 Kč a year, 2 570 Kč a month | same, for 2025. [Finance.cz](https://www.finance.cz/clanky/zdaneni-prace-na-dpp-a-dpc-2027-jak-rust-limitu-vzrostou-a-konec-srazkove-dane-ovlivni-cistou-odmenu/) has the same number for 2027 |
| 23% tax rate | above 1 859 868 Kč a year (36 average wages) or 154 989 Kč a month | [Podnikatel.cz](https://www.podnikatel.cz/clanky/od-jake-vyse-mzdy-a-prijmu-se-bude-v-roce-2027-platit-23-sazba-dane-z-prijmu/), not an official source |
| Social insurance, self-employed | 29.2% of 55% of profit, at least 5 281 Kč a month, from at most 2 479 824 Kč | ČSSZ as above, and [how it is calculated](https://www.cssz.gov.cz/web/cz/osvc-duchodove-pojisteni-stanoveni-vyse-pojistneho) (a page for 2025) |
| Health insurance, self-employed | 13.5% of 50% of profit, at least 3 488 Kč a month | [VZP, payments in 2027](https://www.vzp.cz/o-nas/tiskove-centrum/otazky-tydne/platby-zdravotniho-pojisteni-v-roce-2027), [how it is calculated](https://www.vzp.cz/platci/informace/osvc/vymerovaci-zaklad-a-vypocet-pojistneho) |
| Social insurance, employee | 7.1% | [ČSSZ, rates](https://www.cssz.gov.cz/vyse-a-sazba) |
| Health insurance, employee | 4.5% | Finance.cz as above, not an official source |
| DPP, insurance from | 12 500 Kč a month | ČSSZ as above |

The text of the income tax law couldn't be opened for this check, so nothing here was compared with the law itself.

**Income limits of paušální daň**

- Band 1: 1 000 000 Kč. 1 500 000 Kč if at least 75% of income is from work with 80% or 60% expenses. 2 000 000 Kč if at least 75% is from work with 80% expenses.
- Band 2: 1 500 000 Kč. 2 000 000 Kč if at least 75% is from work with 80% or 60% expenses.
- Band 3: 2 000 000 Kč.

## What is simplified

- **Paušální výdaje** is for work with 60% expenses. All of it is paid in the following year. In reality, at least the minimum insurance is paid every month.
- Lower minimum insurance for new and part-time businesses isn't included.
- Official amounts are rounded to whole koruny, and the income they start from to hundreds. Love rounds to haléře, so a monthly tax can differ by a few koruny.
- An employee with a wage below the minimum wage may pay more health insurance. An employee stops paying social insurance after 2 479 824 Kč in a year.
- Only the basic taxpayer credit is included. There are no credits for children, students or a spouse.
- When a due day is on a weekend or holiday, the real one is the next working day.
