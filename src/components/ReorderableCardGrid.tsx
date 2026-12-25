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
import { GripVertical } from 'lucide-react-native';
import { ChevronLeft, ChevronRight } from './AppIcon';
import {
  HomeCardId,
  moveCardByOffset,
  reorderCardList,
} from '../utils/homeCardOrder';

export interface HomeTaskCardItem {
  id: HomeCardId;
  title: string;
  desc?: string;
  descColor?: string;
  descBold?: boolean;
  iconBg: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  onPress: () => void;
}

interface ReorderableCardGridProps {
  items: HomeTaskCardItem[];
  isEditMode: boolean;
  isCompactMobile: boolean;
  isWideWeb: boolean;
  onEnterEditMode: () => void;
  onReorder: (nextIds: HomeCardId[]) => void;
  onDraggingChange?: (dragging: boolean) => void;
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
  isDraggingThis: boolean;
  onLayoutRect: (id: HomeCardId, rect: SlotRect) => void;
  onStartDrag: (id: HomeCardId) => void;
  onMoveDrag: (id: HomeCardId, dx: number, dy: number) => void;
  onEndDrag: () => void;
  onMoveOffset: (index: number, delta: -1 | 1) => void;
  onEnterEditMode: () => void;
  renderCardContent: (item: HomeTaskCardItem, index: number, total: number) => React.ReactNode;
}

const NativeDraggableCard: React.FC<NativeDraggableCardProps> = ({
  item,
  index,
  total,
  isEditMode,
  isCompactMobile,
  isWideWeb,
  isDraggingThis,
  onLayoutRect,
  onStartDrag,
  onMoveDrag,
  onEndDrag,
  onEnterEditMode,
  renderCardContent,
}) => {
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
        styles.cardSlot,
        isCompactMobile && styles.cardSlotCompact,
        isWideWeb && styles.cardSlotWide,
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
        <TouchableOpacity
          style={[
            styles.taskCard,
            isCompactMobile && styles.taskCardCompact,
            isEditMode && styles.taskCardEditing,
            isDraggingThis && styles.taskCardLifted,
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
      </JiggleCardWrapper>
    </Animated.View>
  );
};

export const ReorderableCardGrid: React.FC<ReorderableCardGridProps> = ({
  items,
  isEditMode,
  isCompactMobile,
  isWideWeb,
  onEnterEditMode,
  onReorder,
  onDraggingChange,
}) => {
  const [webDrag, setWebDrag] = useState<WebDragState | null>(null);
  const [nativeDragId, setNativeDragId] = useState<HomeCardId | null>(null);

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

      return (
        <>
          {!isEditMode && item.badge}

          {isEditMode && (
            <View style={styles.editTopOverlay}>
              <View style={styles.gripBadge}>
                <GripVertical size={13} color="#0066FF" strokeWidth={2.4} />
              </View>
              <View style={styles.orderIndexBadge}>
                <Text style={styles.orderIndexText}>{index + 1}</Text>
              </View>
            </View>
          )}

          <View style={[styles.taskIconBox, { backgroundColor: item.iconBg }]}>
            {item.icon}
          </View>
          <Text style={styles.taskCardTitle} numberOfLines={2}>
            {item.title}
          </Text>
          {Boolean(item.desc) && (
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
              style={styles.quickMoveRow}
              {...(Platform.OS === 'web'
                ? ({ dataSet: { noDrag: 'true' } } as any)
                : {})}
            >
              <TouchableOpacity
                style={[
                  styles.quickMoveBtn,
                  !canMovePrev && styles.quickMoveBtnDisabled,
                ]}
                disabled={!canMovePrev}
                onPress={() => handleMoveOffset(index, -1)}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <ChevronLeft
                  size={15}
                  color={canMovePrev ? '#0066FF' : '#CBD5E1'}
                />
              </TouchableOpacity>
              <Text style={styles.quickMoveHint}>Kéo thả</Text>
              <TouchableOpacity
                style={[
                  styles.quickMoveBtn,
                  !canMoveNext && styles.quickMoveBtnDisabled,
                ]}
                disabled={!canMoveNext}
                onPress={() => handleMoveOffset(index, 1)}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <ChevronRight
                  size={15}
                  color={canMoveNext ? '#0066FF' : '#CBD5E1'}
                />
              </TouchableOpacity>
            </View>
          )}
        </>
      );
    },
    [isEditMode, handleMoveOffset]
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
      style={[
        styles.gridContainer,
        isCompactMobile && { gap: 8 },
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
              isDraggingThis={nativeDragId === item.id}
              onLayoutRect={handleNativeLayout}
              onStartDrag={handleNativeStartDrag}
              onMoveDrag={handleNativeMoveDrag}
              onEndDrag={handleNativeEndDrag}
              onMoveOffset={handleMoveOffset}
              onEnterEditMode={onEnterEditMode}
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
              styles.cardSlot,
              isCompactMobile && styles.cardSlotCompact,
              isWideWeb && styles.cardSlotWide,
              isEditMode && (styles.webDraggableSlot as any),
            ]}
          >
            <JiggleCardWrapper
              enabled={isEditMode}
              isDragging={isWebPlaceholder}
              index={index}
            >
              <TouchableOpacity
                style={[
                  styles.taskCard,
                  isCompactMobile && styles.taskCardCompact,
                  isEditMode && styles.taskCardEditing,
                  isWebPlaceholder && styles.taskCardPlaceholder,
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
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    minHeight: 104,
    justifyContent: 'flex-start',
    position: 'relative',
  },
  taskCardCompact: {
    padding: 12,
    borderRadius: 14,
    minHeight: 96,
  },
  taskCardEditing: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#3B82F6',
    backgroundColor: '#F8FBFF',
    paddingTop: 26,
    paddingBottom: 10,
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
  gripBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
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
  orderIndexText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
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
});
