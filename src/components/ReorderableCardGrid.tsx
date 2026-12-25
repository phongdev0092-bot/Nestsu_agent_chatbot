import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CircleQuestionMark, GripVertical } from 'lucide-react-native';
import { ChevronLeft, ChevronRight } from './AppIcon';
import {
  HomeCardId,
  moveCardByOffset,
  reorderCardList,
} from '../utils/homeCardOrder';
import {
  HomeGridMetrics,
  computeExactSlotWidth,
  computeHomeGridMetrics,
} from '../utils/homeGridLayout';

export interface HomeTaskCardItem {
  id: HomeCardId;
  title: string;
  desc?: string;
  descColor?: string;
  descBold?: boolean;
  iconBg: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  compactBadge?: React.ReactNode;
  hasGuide?: boolean;
  onPress: () => void;
}

interface ReorderableCardGridProps {
  items: HomeTaskCardItem[];
  isEditMode: boolean;
  isCompactMobile: boolean;
  isWideWeb: boolean;
  gridMetrics?: HomeGridMetrics;
  onEnterEditMode: () => void;
  onReorder: (nextIds: HomeCardId[]) => void;
  onDraggingChange?: (dragging: boolean) => void;
  onPressGuide?: (item: HomeTaskCardItem) => void;
}

interface SlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WebDragState {
  id: HomeCardId;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
  clientX: number;
  clientY: number;
  moved: boolean;
}

const LONG_PRESS_MS = 380;
const SWAP_COOLDOWN_MS = 120;

interface JiggleCardWrapperProps {
  enabled: boolean;
  isDragging: boolean;
  index: number;
  children: React.ReactNode;
}

const JiggleCardWrapper: React.FC<JiggleCardWrapperProps> = ({
  enabled,
  isDragging,
  index,
  children,
}) => {
  const wiggle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!enabled || isDragging) {
      wiggle.stopAnimation();
      wiggle.setValue(0);
      return;
    }

    const dir = index % 2 === 0 ? 1 : -1;
    const duration = 125 + (index % 3) * 14;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wiggle, {
          toValue: dir,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(wiggle, {
          toValue: -dir,
          duration: duration * 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(wiggle, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      wiggle.setValue(0);
    };
  }, [enabled, isDragging, index, wiggle]);

  const rotate = wiggle.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-1.15deg', '1.15deg'],
  });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>
  );
};

interface NativeDraggableCardProps {
  item: HomeTaskCardItem;
  index: number;
  total: number;
  isEditMode: boolean;
  isCompactMobile: boolean;
  isWideWeb: boolean;
  metrics: HomeGridMetrics;
  slotWidthStyle: { width: number | string };
  isDraggingThis: boolean;
  onLayoutRect: (id: HomeCardId, rect: SlotRect) => void;
  onStartDrag: (id: HomeCardId) => void;
  onMoveDrag: (id: HomeCardId, dx: number, dy: number) => void;
  onEndDrag: () => void;
  onMoveOffset: (index: number, delta: -1 | 1) => void;
  onEnterEditMode: () => void;
  onPressGuide?: (item: HomeTaskCardItem) => void;
  renderCardContent: (item: HomeTaskCardItem, index: number, total: number) => React.ReactNode;
}

const NativeDraggableCard: React.FC<NativeDraggableCardProps> = ({
  item,
  index,
  total,
  isEditMode,
  isCompactMobile,
  metrics,
  slotWidthStyle,
  isDraggingThis,
  onLayoutRect,
  onStartDrag,
  onMoveDrag,
  onEndDrag,
  onEnterEditMode,
  onPressGuide,
  renderCardContent,
}) => {
  const isMobileTile = metrics.isMobileOneScreenTile;
  const is4Col = metrics.mode === 'mobile-4col';
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const latestRef = useRef({
    id: item.id,
    isEditMode,
    onStartDrag,
    onMoveDrag,
    onEndDrag,
  });
  latestRef.current = {
    id: item.id,
    isEditMode,
    onStartDrag,
    onMoveDrag,
    onEndDrag,
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gs) =>
          latestRef.current.isEditMode &&
          (Math.abs(gs.dx) > 6 || Math.abs(gs.dy) > 6),
        onPanResponderGrant: () => {
          pan.setValue({ x: 0, y: 0 });
          latestRef.current.onStartDrag(latestRef.current.id);
        },
        onPanResponderMove: (_evt, gs) => {
          pan.setValue({ x: gs.dx, y: gs.dy });
          latestRef.current.onMoveDrag(latestRef.current.id, gs.dx, gs.dy);
        },
        onPanResponderRelease: () => {
          pan.setValue({ x: 0, y: 0 });
          latestRef.current.onEndDrag();
        },
        onPanResponderTerminate: () => {
          pan.setValue({ x: 0, y: 0 });
          latestRef.current.onEndDrag();
        },
      }),
    [pan]
  );

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { x, y, width, height } = e.nativeEvent.layout;
      onLayoutRect(item.id, { x, y, width, height });
    },
    [item.id, onLayoutRect]
  );

  return (
    <Animated.View
      onLayout={handleLayout}
      {...(isEditMode ? panResponder.panHandlers : {})}
      style={[
        slotWidthStyle as any,
        isDraggingThis && styles.nativeDraggingSlot,
        isDraggingThis && {
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { scale: 1.04 },
          ],
        },
      ]}
    >
      <JiggleCardWrapper
        enabled={isEditMode}
        isDragging={isDraggingThis}
        index={index}
      >
        <View
          style={[
            styles.taskCard,
            isCompactMobile && styles.taskCardCompact,
            isMobileTile && styles.taskCardMobileTile,
            is4Col && styles.taskCardMobileTile4Col,
            { minHeight: metrics.tileMinHeight },
            isEditMode && styles.taskCardEditing,
            isDraggingThis && styles.taskCardLifted,
          ]}
        >
          <TouchableOpacity
            style={[
              styles.taskCardPressArea,
              isCompactMobile && styles.taskCardPressAreaCompact,
              isMobileTile && styles.taskCardPressAreaMobileTile,
              is4Col && styles.taskCardPressAreaMobileTile4Col,
              { minHeight: metrics.tileMinHeight },
              isEditMode &&
                (isMobileTile
                  ? styles.taskCardPressAreaEditingMobileTile
                  : styles.taskCardPressAreaEditing),
            ]}
            activeOpacity={isEditMode ? 0.96 : 0.85}
            delayLongPress={LONG_PRESS_MS}
            onLongPress={() => {
              if (!isEditMode) onEnterEditMode();
            }}
            onPress={() => {
              if (!isEditMode) item.onPress();
            }}
          >
            {renderCardContent(item, index, total)}
          </TouchableOpacity>

          {!isEditMode && onPressGuide && item.hasGuide !== false && (
            <TouchableOpacity
              style={[
                styles.guideIconBtn,
                isCompactMobile && styles.guideIconBtnCompact,
                isMobileTile && {
                  top: is4Col ? 3 : 4,
                  right: is4Col ? 3 : 4,
                  width: metrics.guideBtnSize,
                  height: metrics.guideBtnSize,
                  borderRadius: metrics.guideBtnSize / 2,
                },
              ]}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Hướng dẫn sử dụng ${item.title}`}
              onPress={(e: any) => {
                e?.stopPropagation?.();
                onPressGuide(item);
              }}
            >
              <CircleQuestionMark
                size={metrics.guideIconSize}
                color="#0066FF"
                strokeWidth={2.2}
              />
            </TouchableOpacity>
          )}
        </View>
      </JiggleCardWrapper>
    </Animated.View>
  );
};

export const ReorderableCardGrid: React.FC<ReorderableCardGridProps> = ({
  items,
  isEditMode,
  isCompactMobile,
  isWideWeb,
  gridMetrics,
  onEnterEditMode,
  onReorder,
  onDraggingChange,
  onPressGuide,
}) => {
  const [webDrag, setWebDrag] = useState<WebDragState | null>(null);
  const [nativeDragId, setNativeDragId] = useState<HomeCardId | null>(null);
  const [gridContainerWidth, setGridContainerWidth] = useState<number>(0);

  const metrics = useMemo<HomeGridMetrics>(() => {
    if (gridMetrics) return gridMetrics;
    return computeHomeGridMetrics({
      width: isWideWeb ? 960 : isCompactMobile ? 375 : 420,
      height: 760,
      cardCount: items.length,
      isEditing: isEditMode,
    });
  }, [gridMetrics, isWideWeb, isCompactMobile, items.length, isEditMode]);

  const isMobileTile = metrics.isMobileOneScreenTile;
  const is4Col = metrics.mode === 'mobile-4col';

  const slotWidthStyle = useMemo<{ width: number | string }>(() => {
    const exactPx = computeExactSlotWidth(
      gridContainerWidth,
      metrics.columns,
      metrics.gap
    );
    if (exactPx !== null) {
      return { width: exactPx };
    }
    return { width: metrics.fallbackSlotWidthPercent };
  }, [gridContainerWidth, metrics.columns, metrics.gap, metrics.fallbackSlotWidthPercent]);

  const handleGridLayout = useCallback((e: LayoutChangeEvent) => {
    const nextW = Math.floor(e.nativeEvent.layout.width);
    if (nextW > 0) {
      setGridContainerWidth((prev) => (Math.abs(prev - nextW) >= 1 ? nextW : prev));
    }
  }, []);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const webDragRef = useRef<WebDragState | null>(null);
  webDragRef.current = webDrag;

  const lastSwapAtRef = useRef(0);
  const slotRectsRef = useRef<Record<string, SlotRect>>({});
  const nativeOriginRectRef = useRef<SlotRect | null>(null);

  const isDraggingAny = Boolean((webDrag && webDrag.moved) || nativeDragId);

  useEffect(() => {
    onDraggingChange?.(isDraggingAny);
  }, [isDraggingAny, onDraggingChange]);

  useEffect(() => {
    if (!isEditMode) {
      setWebDrag(null);
      setNativeDragId(null);
    }
  }, [isEditMode]);

  const handleMoveOffset = useCallback((index: number, delta: -1 | 1) => {
    const currentIds = itemsRef.current.map((x) => x.id);
    const nextIds = moveCardByOffset(currentIds, index, delta);
    onReorderRef.current(nextIds);
  }, []);

  /* ===================== Web Pointer Drag & Drop (Mobile Safari/Chrome + Desktop) ===================== */
  useEffect(() => {
    if (Platform.OS !== 'web' || !webDrag || typeof window === 'undefined') {
      return;
    }

    const handlePointerMove = (evt: PointerEvent) => {
      const cur = webDragRef.current;
      if (!cur || evt.pointerId !== cur.pointerId) return;

      const dx = evt.clientX - cur.startClientX;
      const dy = evt.clientY - cur.startClientY;
      const moved = cur.moved || Math.hypot(dx, dy) > 5;

      if (moved) {
        evt.preventDefault();
      }

      const updated: WebDragState = {
        ...cur,
        clientX: evt.clientX,
        clientY: evt.clientY,
        moved,
      };
      webDragRef.current = updated;
      setWebDrag(updated);

      if (!moved) return;

      // Tự động cuộn nhẹ khi kéo card sát mép trên/dưới màn hình trên Web (mobile & desktop)
      const edgePx = 72;
      const scrollStep =
        evt.clientY < edgePx
          ? -14
          : evt.clientY > window.innerHeight - edgePx
          ? 14
          : 0;
      if (scrollStep !== 0) {
        const firstCard = document.querySelector('[data-home-card-id]') as HTMLElement | null;
        let scroller: HTMLElement | null = firstCard ? firstCard.parentElement : null;
        while (scroller && scroller !== document.body) {
          const style = window.getComputedStyle(scroller);
          if (
            (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
            scroller.scrollHeight > scroller.clientHeight + 8
          ) {
            scroller.scrollTop += scrollStep;
            break;
          }
          scroller = scroller.parentElement;
        }
        if (!scroller || scroller === document.body) {
          window.scrollBy(0, scrollStep);
        }
      }

      const now = Date.now();
      if (now - lastSwapAtRef.current < SWAP_COOLDOWN_MS) return;

      const nodes = document.querySelectorAll('[data-home-card-id]');
      let hoveredId: HomeCardId | null = null;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i] as HTMLElement;
        const cid = el.getAttribute('data-home-card-id') as HomeCardId | null;
        if (!cid || cid === cur.id) continue;
        const rect = el.getBoundingClientRect();
        if (
          evt.clientX >= rect.left &&
          evt.clientX <= rect.right &&
          evt.clientY >= rect.top &&
          evt.clientY <= rect.bottom
        ) {
          hoveredId = cid;
          break;
        }
      }

      if (hoveredId) {
        const currentIds = itemsRef.current.map((x) => x.id);
        const fromIdx = currentIds.indexOf(cur.id);
        const toIdx = currentIds.indexOf(hoveredId);
        if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
          lastSwapAtRef.current = now;
          onReorderRef.current(reorderCardList(currentIds, fromIdx, toIdx));
        }
      }
    };

    const handlePointerEnd = (evt: PointerEvent) => {
      const cur = webDragRef.current;
      if (!cur || evt.pointerId !== cur.pointerId) return;
      webDragRef.current = null;
      setWebDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [Boolean(webDrag)]);

  const handleWebPointerDown = useCallback(
    (id: HomeCardId, e: any) => {
      if (Platform.OS !== 'web' || !isEditMode) return;
      const nativeEvt = (e && e.nativeEvent) || e;
      if (!nativeEvt) return;
      // Chỉ kéo bằng chuột trái hoặc chạm cảm ứng
      if (typeof nativeEvt.button === 'number' && nativeEvt.button > 0) return;

      const targetEl = nativeEvt.target as HTMLElement | null;
      if (targetEl && typeof targetEl.closest === 'function') {
        if (targetEl.closest('[data-no-drag="true"]')) return;
      }

      const hostEl =
        (targetEl &&
          typeof targetEl.closest === 'function' &&
          (targetEl.closest('[data-home-card-id]') as HTMLElement | null)) ||
        (nativeEvt.currentTarget as HTMLElement | null);
      if (!hostEl || typeof hostEl.getBoundingClientRect !== 'function') return;

      const rect = hostEl.getBoundingClientRect();
      const clientX = Number(nativeEvt.clientX ?? rect.left + rect.width / 2);
      const clientY = Number(nativeEvt.clientY ?? rect.top + rect.height / 2);
      const pointerId = Number(nativeEvt.pointerId ?? 1);

      const nextDrag: WebDragState = {
        id,
        pointerId,
        startClientX: clientX,
        startClientY: clientY,
        grabOffsetX: clientX - rect.left,
        grabOffsetY: clientY - rect.top,
        cardWidth: rect.width,
        cardHeight: rect.height,
        clientX,
        clientY,
        moved: false,
      };
      webDragRef.current = nextDrag;
      setWebDrag(nextDrag);
    },
    [isEditMode]
  );

  /* ===================== Native Layout & Drag Handlers ===================== */
  const handleNativeLayout = useCallback((id: HomeCardId, rect: SlotRect) => {
    slotRectsRef.current[id] = rect;
  }, []);

  const handleNativeStartDrag = useCallback((id: HomeCardId) => {
    nativeOriginRectRef.current = slotRectsRef.current[id] || null;
    setNativeDragId(id);
  }, []);

  const handleNativeMoveDrag = useCallback(
    (id: HomeCardId, dx: number, dy: number) => {
      const now = Date.now();
      if (now - lastSwapAtRef.current < SWAP_COOLDOWN_MS) return;

      const origin = nativeOriginRectRef.current;
      if (!origin) return;

      const centerX = origin.x + origin.width / 2 + dx;
      const centerY = origin.y + origin.height / 2 + dy;

      const currentIds = itemsRef.current.map((x) => x.id);
      const fromIdx = currentIds.indexOf(id);
      if (fromIdx < 0) return;

      for (let i = 0; i < currentIds.length; i++) {
        const candidateId = currentIds[i];
        if (candidateId === id) continue;
        const rect = slotRectsRef.current[candidateId];
        if (!rect) continue;
        if (
          centerX >= rect.x &&
          centerX <= rect.x + rect.width &&
          centerY >= rect.y &&
          centerY <= rect.y + rect.height
        ) {
          lastSwapAtRef.current = now;
          onReorderRef.current(reorderCardList(currentIds, fromIdx, i));
          break;
        }
      }
    },
    []
  );

  const handleNativeEndDrag = useCallback(() => {
    nativeOriginRectRef.current = null;
    setNativeDragId(null);
  }, []);

  const renderCardInner = useCallback(
    (item: HomeTaskCardItem, index: number, total: number, isGhost = false) => {
      const canMovePrev = index > 0;
      const canMoveNext = index < total - 1;
      const activeBadge = isMobileTile ? item.compactBadge || null : item.badge;

      return (
        <>
          {!isEditMode && activeBadge}

          {isEditMode && (
            <View
              style={[
                styles.editTopOverlay,
                isMobileTile && styles.editTopOverlayMobileTile,
              ]}
            >
              <View
                style={[
                  styles.gripBadge,
                  isMobileTile && styles.gripBadgeMobileTile,
                ]}
              >
                <GripVertical
                  size={isMobileTile ? 10.5 : 13}
                  color="#0066FF"
                  strokeWidth={2.4}
                />
              </View>
              <View
                style={[
                  styles.orderIndexBadge,
                  isMobileTile && styles.orderIndexBadgeMobileTile,
                ]}
              >
                <Text
                  style={[
                    styles.orderIndexText,
                    isMobileTile && styles.orderIndexTextMobileTile,
                  ]}
                >
                  {index + 1}
                </Text>
              </View>
            </View>
          )}

          <View
            style={[
              styles.taskIconBox,
              {
                backgroundColor: item.iconBg,
                width: metrics.iconBoxSize,
                height: metrics.iconBoxSize,
                borderRadius: is4Col ? 10 : isMobileTile ? 11 : 12,
                marginBottom: is4Col ? 4 : isMobileTile ? 5 : 10,
              },
            ]}
          >
            {item.icon}
          </View>
          <Text
            style={[
              styles.taskCardTitle,
              {
                fontSize: metrics.titleFontSize,
                lineHeight: metrics.titleLineHeight,
              },
              isMobileTile && styles.taskCardTitleMobileTile,
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          {metrics.showDesc && Boolean(item.desc) && (
            <Text
              style={[
                styles.taskCardDesc,
                item.descColor ? { color: item.descColor } : null,
                item.descBold ? { fontWeight: '700' } : null,
              ]}
              numberOfLines={2}
            >
              {item.desc}
            </Text>
          )}

          {isEditMode && !isGhost && (
            <View
              style={[
                styles.quickMoveRow,
                isMobileTile && styles.quickMoveRowMobileTile,
              ]}
              {...(Platform.OS === 'web'
                ? ({ dataSet: { noDrag: 'true' } } as any)
                : {})}
            >
              <TouchableOpacity
                style={[
                  styles.quickMoveBtn,
                  isMobileTile && styles.quickMoveBtnMobileTile,
                  !canMovePrev && styles.quickMoveBtnDisabled,
                ]}
                disabled={!canMovePrev}
                onPress={() => handleMoveOffset(index, -1)}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <ChevronLeft
                  size={isMobileTile ? 13 : 15}
                  color={canMovePrev ? '#0066FF' : '#CBD5E1'}
                />
              </TouchableOpacity>
              {!isMobileTile && (
                <Text style={styles.quickMoveHint}>Kéo thả</Text>
              )}
              <TouchableOpacity
                style={[
                  styles.quickMoveBtn,
                  isMobileTile && styles.quickMoveBtnMobileTile,
                  !canMoveNext && styles.quickMoveBtnDisabled,
                ]}
                disabled={!canMoveNext}
                onPress={() => handleMoveOffset(index, 1)}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <ChevronRight
                  size={isMobileTile ? 13 : 15}
                  color={canMoveNext ? '#0066FF' : '#CBD5E1'}
                />
              </TouchableOpacity>
            </View>
          )}
        </>
      );
    },
    [isEditMode, handleMoveOffset, isMobileTile, is4Col, metrics]
  );

  const draggedWebItem =
    Platform.OS === 'web' && webDrag && webDrag.moved
      ? items.find((x) => x.id === webDrag.id) || null
      : null;
  const draggedWebIndex = draggedWebItem
    ? items.findIndex((x) => x.id === draggedWebItem.id)
    : -1;

  return (
    <View
      onLayout={handleGridLayout}
      style={[
        styles.gridContainer,
        { gap: metrics.gap },
      ]}
    >
      {items.map((item, index) => {
        if (Platform.OS !== 'web') {
          return (
            <NativeDraggableCard
              key={item.id}
              item={item}
              index={index}
              total={items.length}
              isEditMode={isEditMode}
              isCompactMobile={isCompactMobile}
              isWideWeb={isWideWeb}
              metrics={metrics}
              slotWidthStyle={slotWidthStyle}
              isDraggingThis={nativeDragId === item.id}
              onLayoutRect={handleNativeLayout}
              onStartDrag={handleNativeStartDrag}
              onMoveDrag={handleNativeMoveDrag}
              onEndDrag={handleNativeEndDrag}
              onMoveOffset={handleMoveOffset}
              onEnterEditMode={onEnterEditMode}
              onPressGuide={onPressGuide}
              renderCardContent={(it, idx, tot) => renderCardInner(it, idx, tot)}
            />
          );
        }

        const isWebPlaceholder = Boolean(
          webDrag && webDrag.moved && webDrag.id === item.id
        );

        const webSlotProps: any = {
          dataSet: { homeCardId: item.id },
          onPointerDown: (e: any) => handleWebPointerDown(item.id, e),
        };

        return (
          <View
            key={item.id}
            {...webSlotProps}
            style={[
              slotWidthStyle as any,
              isEditMode && (styles.webDraggableSlot as any),
            ]}
          >
            <JiggleCardWrapper
              enabled={isEditMode}
              isDragging={isWebPlaceholder}
              index={index}
            >
              <View
                style={[
                  styles.taskCard,
                  isCompactMobile && styles.taskCardCompact,
                  isMobileTile && styles.taskCardMobileTile,
                  is4Col && styles.taskCardMobileTile4Col,
                  { minHeight: metrics.tileMinHeight },
                  isEditMode && styles.taskCardEditing,
                  isWebPlaceholder && styles.taskCardPlaceholder,
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.taskCardPressArea,
                    isCompactMobile && styles.taskCardPressAreaCompact,
                    isMobileTile && styles.taskCardPressAreaMobileTile,
                    is4Col && styles.taskCardPressAreaMobileTile4Col,
                    { minHeight: metrics.tileMinHeight },
                    isEditMode &&
                      (isMobileTile
                        ? styles.taskCardPressAreaEditingMobileTile
                        : styles.taskCardPressAreaEditing),
                  ]}
                  activeOpacity={isEditMode ? 1 : 0.85}
                  delayLongPress={LONG_PRESS_MS}
                  onLongPress={() => {
                    if (!isEditMode) onEnterEditMode();
                  }}
                  onPress={() => {
                    if (!isEditMode) item.onPress();
                  }}
                >
                  {renderCardInner(item, index, items.length)}
                </TouchableOpacity>

                {!isEditMode && onPressGuide && item.hasGuide !== false && (
                  <TouchableOpacity
                    style={[
                      styles.guideIconBtn,
                      isCompactMobile && styles.guideIconBtnCompact,
                      isMobileTile && {
                        top: is4Col ? 3 : 4,
                        right: is4Col ? 3 : 4,
                        width: metrics.guideBtnSize,
                        height: metrics.guideBtnSize,
                        borderRadius: metrics.guideBtnSize / 2,
                      },
                    ]}
                    activeOpacity={0.75}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Hướng dẫn sử dụng ${item.title}`}
                    {...({
                      dataSet: { noDrag: 'true' },
                      title: `Hướng dẫn sử dụng ${item.title}`,
                    } as any)}
                    onPress={(e: any) => {
                      e?.stopPropagation?.();
                      onPressGuide(item);
                    }}
                  >
                    <CircleQuestionMark
                      size={metrics.guideIconSize}
                      color="#0066FF"
                      strokeWidth={2.2}
                    />
                  </TouchableOpacity>
                )}
              </View>
            </JiggleCardWrapper>
          </View>
        );
      })}

      {/* Bản sao nổi đi theo ngón tay / con trỏ chuột trên Web */}
      {Platform.OS === 'web' && webDrag && webDrag.moved && draggedWebItem && (
        <View
          pointerEvents="none"
          style={[
            styles.webGhostCard as any,
            isMobileTile && (styles.webGhostCardMobileTile as any),
            {
              left: webDrag.clientX - webDrag.grabOffsetX,
              top: webDrag.clientY - webDrag.grabOffsetY,
              width: webDrag.cardWidth,
              minHeight: webDrag.cardHeight,
            },
          ]}
        >
          {renderCardInner(
            draggedWebItem,
            draggedWebIndex >= 0 ? draggedWebIndex : 0,
            items.length,
            true
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 10,
  },
  cardSlot: {
    width: '48.2%',
  },
  cardSlotCompact: {
    width: '48.4%',
  },
  cardSlotWide: {
    width: '32%',
  },
  webDraggableSlot: {
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'grab',
  } as any,
  nativeDraggingSlot: {
    zIndex: 999,
    elevation: 12,
  },
  taskCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    minHeight: 104,
    position: 'relative',
  },
  taskCardCompact: {
    borderRadius: 14,
    minHeight: 96,
  },
  taskCardMobileTile: {
    borderRadius: 14,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  taskCardMobileTile4Col: {
    borderRadius: 12,
  },
  taskCardPressArea: {
    width: '100%',
    padding: 14,
    minHeight: 104,
    justifyContent: 'flex-start',
    position: 'relative',
  },
  taskCardPressAreaCompact: {
    padding: 12,
    minHeight: 96,
  },
  taskCardPressAreaMobileTile: {
    paddingHorizontal: 6,
    paddingTop: 10,
    paddingBottom: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCardPressAreaMobileTile4Col: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 6,
  },
  taskCardPressAreaEditing: {
    paddingTop: 26,
    paddingBottom: 10,
  },
  taskCardPressAreaEditingMobileTile: {
    paddingHorizontal: 4,
    paddingTop: 21,
    paddingBottom: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideIconBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  guideIconBtnCompact: {
    top: 7,
    right: 7,
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  taskCardEditing: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#3B82F6',
    backgroundColor: '#F8FBFF',
  },
  taskCardPlaceholder: {
    opacity: 0.28,
    borderColor: '#0066FF',
    backgroundColor: '#DBEAFE',
  },
  taskCardLifted: {
    borderStyle: 'solid',
    borderColor: '#0066FF',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 14,
  },
  editTopOverlay: {
    position: 'absolute',
    top: 7,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  editTopOverlayMobileTile: {
    top: 3,
    left: 4,
    right: 4,
  },
  gripBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gripBadgeMobileTile: {
    width: 17,
    height: 17,
    borderRadius: 5,
  },
  orderIndexBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0066FF',
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderIndexBadgeMobileTile: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
  },
  orderIndexText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  orderIndexTextMobileTile: {
    fontSize: 9,
  },
  taskIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  taskCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  taskCardTitleMobileTile: {
    textAlign: 'center',
    marginBottom: 0,
    width: '100%',
  },
  taskCardDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  quickMoveRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  quickMoveRowMobileTile: {
    marginTop: 5,
    paddingTop: 4,
    width: '100%',
    justifyContent: 'center',
    gap: 5,
  },
  quickMoveBtn: {
    width: 30,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMoveBtnMobileTile: {
    flex: 1,
    maxWidth: 34,
    height: 21,
    borderRadius: 6,
  },
  quickMoveBtnDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  quickMoveHint: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  webGhostCard: {
    position: 'fixed',
    zIndex: 9999,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    paddingTop: 26,
    borderWidth: 2,
    borderColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    transform: [{ scale: 1.04 }],
    cursor: 'grabbing',
  } as any,
  webGhostCardMobileTile: {
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingTop: 21,
    paddingBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
  } as any,
});
