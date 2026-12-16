import { usePathname, useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  needsScroll,
  nextStepIndex,
  placeCard,
  prevStepIndex,
  scrollTargetTop,
  spotlightRect,
  TOUR_STEPS,
  type Rect,
  type TourRoute,
} from '../core/tour';
import { color, font, radius, space, type } from './theme';

/**
 * The guided tour's runtime: which elements can be pointed at, and the overlay
 * that points at them. The steps themselves — order, screen, target, card
 * placement — come from `src/core/tour.ts`.
 *
 * The overlay is passive: it blocks the app underneath and moves on only via
 * its own Next / Back / Skip, so a stray tap can never leave the tour pointing
 * at a screen the user has navigated away from.
 */

type Measurable = View;
type Scroller = { ref: ScrollView | null; offset: number };

type TourContextValue = {
  active: boolean;
  start: () => void;
  registerTarget: (id: string, node: Measurable | null, pinned?: boolean) => void;
  registerScroller: (route: TourRoute, scroller: Scroller | null) => void;
};

const TourContext = createContext<TourContextValue>({
  active: false,
  start: () => {},
  registerTarget: () => {},
  registerScroller: () => {},
});

export function useTour() {
  return useContext(TourContext);
}

/**
 * Marks an element the tour can spotlight. Renders a plain View around `children`.
 * `pinned`: the element stays put while the screen scrolls (a sticky button,
 * the tab bar), so the tour never scrolls the screen to reach it.
 */
export function TourTarget({
  id,
  children,
  style,
  pinned,
}: {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  pinned?: boolean;
}) {
  const { registerTarget } = useTour();
  const ref = useCallback((node: View | null) => registerTarget(id, node, pinned), [id, pinned, registerTarget]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/**
 * Spread onto a screen's ScrollView so the tour can scroll a target into view
 * before spotlighting it: `<ScrollView {...useTourScroll('/log')}>`.
 */
export function useTourScroll(route: TourRoute) {
  const { registerScroller } = useTour();
  const scroller = useRef<Scroller>({ ref: null, offset: 0 }).current;
  useEffect(() => {
    registerScroller(route, scroller);
    return () => registerScroller(route, null);
  }, [route, scroller, registerScroller]);
  return {
    ref: (node: ScrollView | null) => {
      scroller.ref = node;
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scroller.offset = e.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 32,
  };
}

function measure(node: Measurable): Promise<Rect | null> {
  // react-native-web's measureInWindow ignores the scroll offset of an
  // enclosing ScrollView (off by exactly its scrollTop), so on web the DOM's
  // own viewport rect is the reliable reading. Native measureInWindow is exact.
  const dom = node as unknown as { getBoundingClientRect?: () => DOMRect };
  if (Platform.OS === 'web' && typeof dom.getBoundingClientRect === 'function') {
    const r = dom.getBoundingClientRect();
    return Promise.resolve(r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null);
  }
  return new Promise((resolve) => {
    try {
      node.measureInWindow((x, y, width, height) =>
        resolve(width > 0 && height > 0 ? { x, y, width, height } : null)
      );
    } catch {
      resolve(null);
    }
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Measures until two readings agree — i.e. a scroll or screen transition has come to rest. */
async function measureSettled(node: Measurable, isCancelled: () => boolean): Promise<Rect | null> {
  let prev = await measure(node);
  for (let i = 0; i < 10 && !isCancelled(); i++) {
    await wait(90);
    const cur = await measure(node);
    if (prev && cur && Math.abs(prev.y - cur.y) < 1 && Math.abs(prev.x - cur.x) < 1) return cur;
    prev = cur;
  }
  return prev;
}

/** The card's height before it has rendered once — close enough to place a scroll. */
const CARD_HEIGHT_ESTIMATE = 300;

export function TourProvider({
  children,
  suspended,
  onFinish,
}: {
  children: ReactNode;
  /** True while the lock screen or the privacy cover is up — the tour waits underneath. */
  suspended: boolean;
  /** Finished or skipped: record it so the tour doesn't start on its own again. */
  onFinish: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const targets = useRef(new Map<string, Measurable>()).current;
  const pinnedTargets = useRef(new Set<string>()).current;
  const scrollers = useRef(new Map<TourRoute, Scroller>()).current;
  const [index, setIndex] = useState<number | null>(null);
  const [spot, setSpot] = useState<Rect | null>(null);
  const [measuring, setMeasuring] = useState(false);

  const registerTarget = useCallback(
    (id: string, node: Measurable | null, pinned?: boolean) => {
      if (node) targets.set(id, node);
      else targets.delete(id);
      if (node && pinned) pinnedTargets.add(id);
      else pinnedTargets.delete(id);
    },
    [targets, pinnedTargets]
  );
  const registerScroller = useCallback(
    (route: TourRoute, s: Scroller | null) => {
      if (s) scrollers.set(route, s);
      else scrollers.delete(route);
    },
    [scrollers]
  );

  const start = useCallback(() => {
    // Replayed from Settings (or anywhere deeper): back to the tabs first.
    if (router.canDismiss()) router.dismissAll();
    setSpot(null);
    setIndex(0);
  }, [router]);

  const end = useCallback(() => {
    if (pathname === '/log' && router.canGoBack()) router.back();
    setIndex(null);
    setSpot(null);
    onFinish();
  }, [onFinish, pathname, router]);

  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const step = index === null ? null : TOUR_STEPS[index];

  // Each step: get onto its screen, scroll its target into view, measure it.
  useEffect(() => {
    if (!step || suspended) return;
    let cancelled = false;
    setMeasuring(true);
    setSpot(null);

    (async () => {
      let moved = false;
      if (step.route === '/log' && pathname !== '/log') {
        router.push('/log');
        moved = true;
      } else if (step.route === '/' && pathname === '/log') {
        router.back();
        moved = true;
      }
      // Let a screen transition finish, or the measurement catches it mid-slide.
      await wait(moved ? 450 : 60);

      let rect: Rect | null = null;
      if (step.target) {
        for (let attempt = 0; attempt < 12 && !cancelled; attempt++) {
          const node = targets.get(step.target);
          rect = node ? await measureSettled(node, () => cancelled) : null;
          if (rect) break;
          await wait(120);
        }
        const scroller = scrollers.get(step.route);
        if (rect && scroller?.ref && !pinnedTargets.has(step.target) && needsScroll(rect, window)) {
          const top = scrollTargetTop(rect, window, CARD_HEIGHT_ESTIMATE, insets.top + 60);
          const goal = Math.max(0, scroller.offset + rect.y - top);
          // Not animated: a smooth scroll's start and end are up to the platform (and
          // much later in a throttled background tab), and measuring mid-scroll puts
          // the spotlight in the wrong place. A jump lands where the measurement expects.
          scroller.ref.scrollTo({ y: goal, animated: false });
          await wait(60);
          const node = targets.get(step.target);
          rect = node ? await measureSettled(node, () => cancelled) : rect;
        }
      }
      if (cancelled) return;
      setSpot(rect ? spotlightRect(rect, window) : null);
      setMeasuring(false);
    })();

    return () => {
      cancelled = true;
    };
    // `pathname` is read, not watched: the effect drives navigation itself and
    // must not restart halfway when the route it just pushed arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, suspended, window.width, window.height]);

  const next = useCallback(() => {
    if (index === null) return;
    const n = nextStepIndex(index);
    if (n === null) end();
    else setIndex(n);
  }, [end, index]);

  const back = useCallback(() => {
    if (index === null) return;
    const p = prevStepIndex(index);
    if (p !== null) setIndex(p);
  }, [index]);

  // Android back steps back through the tour instead of leaving the screen under it.
  useEffect(() => {
    if (index === null || suspended) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index === 0) end();
      else back();
      return true;
    });
    return () => sub.remove();
  }, [back, end, index, suspended]);

  const value = useMemo(
    () => ({ active: index !== null, start, registerTarget, registerScroller }),
    [index, start, registerTarget, registerScroller]
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {index !== null && step && !suspended ? (
        <TourOverlay
          stepId={step.id}
          index={index}
          total={TOUR_STEPS.length}
          spot={spot}
          ready={!measuring}
          onNext={next}
          onBack={back}
          onSkip={end}
        />
      ) : null}
    </TourContext.Provider>
  );
}

function TourOverlay({
  stepId,
  index,
  total,
  spot,
  ready,
  onNext,
  onBack,
  onSkip,
}: {
  stepId: string;
  index: number;
  total: number;
  spot: Rect | null;
  ready: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [cardHeight, setCardHeight] = useState(220);
  const last = index === total - 1;

  const place = placeCard(spot, window, cardHeight, {
    safeTop: insets.top + space.sm,
    safeBottom: insets.bottom + space.sm,
  });

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      {/* Swallows every tap on the app beneath — the tour moves only via its own buttons. */}
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => {}} />

      {spot ? (
        <>
          <View pointerEvents="none" style={[styles.scrim, { top: 0, left: 0, right: 0, height: spot.y }]} />
          <View
            pointerEvents="none"
            style={[styles.scrim, { top: spot.y + spot.height, left: 0, right: 0, bottom: 0 }]}
          />
          <View
            pointerEvents="none"
            style={[styles.scrim, { top: spot.y, left: 0, width: spot.x, height: spot.height }]}
          />
          <View
            pointerEvents="none"
            style={[styles.scrim, { top: spot.y, left: spot.x + spot.width, right: 0, height: spot.height }]}
          />
          <View
            pointerEvents="none"
            style={[styles.ring, { top: spot.y, left: spot.x, width: spot.width, height: spot.height }]}
          />
        </>
      ) : (
        <View pointerEvents="none" style={[styles.scrim, StyleSheet.absoluteFill]} />
      )}

      {ready ? (
        <View
          onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
          accessibilityLiveRegion="polite"
          style={[styles.card, { top: place.top }]}>
          <Text style={styles.counter}>{t('tour.stepOf', { step: index + 1, total })}</Text>
          <Text style={styles.title} accessibilityRole="header">
            {t(`tour.steps.${stepId}.title`)}
          </Text>
          <Text style={styles.body}>{t(`tour.steps.${stepId}.body`)}</Text>

          <View style={styles.dots}>
            {Array.from({ length: total }, (_, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotActive, i < index && styles.dotDone]} />
            ))}
          </View>

          <View style={styles.actions}>
            {last ? (
              <View />
            ) : (
              <Pressable onPress={onSkip} accessibilityRole="button" hitSlop={10}>
                <Text style={styles.skip}>{t('tour.skip')}</Text>
              </Pressable>
            )}
            <View style={styles.actionsRight}>
              {index > 0 ? (
                <Pressable onPress={onBack} accessibilityRole="button" hitSlop={10} style={styles.backButton}>
                  <Text style={styles.backLabel}>{t('tour.back')}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={onNext} accessibilityRole="button" style={styles.nextButton}>
                <Text style={styles.nextLabel}>
                  {last ? t('tour.finish') : index === 0 ? t('tour.start') : t('tour.next')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', backgroundColor: color.scrim },
  ring: {
    position: 'absolute',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: color.goldLight,
  },
  card: {
    position: 'absolute',
    left: space.gutter,
    right: space.gutter,
    backgroundColor: color.card,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.sm,
  },
  counter: { ...type.metaSm, color: color.goldText, letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontFamily: font.serif, fontSize: 26, lineHeight: 30, color: color.ink },
  body: { fontFamily: font.sans, fontSize: 15, lineHeight: 21, color: color.textSoft },
  dots: { flexDirection: 'row', gap: 5, marginTop: space.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.faint, opacity: 0.45 },
  dotActive: { width: 18, backgroundColor: color.coral, opacity: 1 },
  dotDone: { backgroundColor: color.goldLight, opacity: 1 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.md },
  actionsRight: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  skip: { fontFamily: font.sansSemi, fontSize: 14, color: color.textSoft },
  backButton: { paddingVertical: space.sm, paddingHorizontal: space.xs },
  backLabel: { fontFamily: font.sansSemi, fontSize: 14, color: color.ink },
  nextButton: {
    backgroundColor: color.ink,
    borderRadius: radius.pill,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
  },
  nextLabel: { fontFamily: font.sansBold, fontSize: 14, color: color.onInk },
});
