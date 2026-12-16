import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayLabel } from '../../src/core/selectors';
import { useOrbitData } from '../../src/data/store';
import { tActivity, translateEnum } from '../../src/ui/i18nHelpers';
import { Screen } from '../../src/ui/Screen';
import { alpha, color, radius, scoreColor, scoreTextColor, space, type } from '../../src/ui/theme';

export default function TimelineScreen() {
  const router = useRouter();
  const data = useOrbitData();
  const { t, i18n } = useTranslation();

  return (
    <Screen>
      <Text style={styles.title}>{t('timeline.title')}</Text>
      <Text style={styles.sub}>{t('timeline.sub')}</Text>

      {data.history.length === 0 ? (
        <Text style={styles.empty}>{t('timeline.empty')}</Text>
      ) : (
        data.history.map((group) => (
          <View key={group.month} style={{ marginBottom: space.xxl }}>
            <Text style={styles.monthLabel}>{group.month}</Text>
            <View style={styles.rail}>
              {group.items.map((d) => (
                <View key={d.id} style={styles.item}>
                  <View style={[styles.dot, { backgroundColor: scoreColor(d.score) }]} />
                  <Pressable
                    onPress={() => router.push({ pathname: '/date/[id]', params: { id: d.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={t('timeline.rowA11y', {
                      name: d.personName,
                      activity: tActivity(t, d.activity),
                      day: dayLabel(d.day, i18n.language),
                      score: d.score,
                    })}
                    style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{d.personName}</Text>
                      <Text style={styles.meta}>
                        {tActivity(t, d.activity)} · {dayLabel(d.day, i18n.language)}
                      </Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: alpha(scoreColor(d.score), 0.12) }]}>
                      <Text style={[styles.pillText, { color: scoreTextColor(d.score) }]}>{d.score}</Text>
                    </View>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...type.screenTitle, color: color.ink, marginBottom: 4 },
  sub: { ...type.meta, color: color.faint, marginBottom: space.xxl },
  empty: { ...type.bodySm, color: color.faint },
  monthLabel: { ...type.sectionLabel, color: color.faint, marginBottom: space.md },
  rail: { paddingLeft: 22, borderLeftWidth: 2, borderLeftColor: color.cardBorderStrong },
  item: { position: 'relative', paddingBottom: space.md },
  dot: { position: 'absolute', left: -29, top: 4, width: 12, height: 12, borderRadius: 6, borderWidth: 2.5, borderColor: color.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.card, borderWidth: 1, borderColor: color.cardBorder, borderRadius: radius.md, padding: 13 },
  name: { ...type.rowTitle, color: color.ink },
  meta: { ...type.metaSm, color: color.faint },
  pill: { minWidth: 40, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 12, alignItems: 'center' },
  pillText: { ...type.rowTitle, fontSize: 15 },
});
