import i18n from '..';

const cases: Record<string, Record<number, string>> = {
  en: { 0: 'weeks', 1: 'week', 2: 'weeks', 5: 'weeks' },
  de: { 0: 'Wochen', 1: 'Woche', 2: 'Wochen' },
  ru: { 0: 'недель', 1: 'неделя', 2: 'недели', 5: 'недель', 21: 'неделя' },
  uk: { 0: 'тижнів', 1: 'тиждень', 2: 'тижні', 5: 'тижнів', 21: 'тиждень' },
};

describe('streak unit agrees with the number (U10)', () => {
  for (const [lng, byCount] of Object.entries(cases)) {
    test(lng, () => {
      for (const [count, word] of Object.entries(byCount)) {
        expect([count, i18n.t('home.weeks', { lng, count: Number(count) })]).toEqual([count, word]);
      }
    });
  }
});
