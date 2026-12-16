import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  Check,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from './AppIcon';
import {
  createInitialNestsuMessages,
  executeNestsuMenuAction,
  fetchNestsuHealth,
  formatChatTime,
  getNestsuActionPendingLabel,
  getNestsuPendingLabel,
  isNestsuAsyncAction,
  NestsuHealthStatus,
  NestsuMenuAction,
  NestsuMessage,
  NestsuPendingIntent,
  requestNestsuReply,
  resolveNestsuMenuAction,
} from '../services/nestsuChatService';
import { EmployeeProfile } from '../services/sheetAuthService';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export interface NestsuChatbotProps {
  profile: EmployeeProfile;
}

/**
 * Biểu tượng Vector AI độc quyền của trợ lý NESTSU
 */
const NestsuAvatarSvg: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48">
    <Defs>
      <SvgLinearGradient id="nestsuBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <Stop offset="0%" stopColor="#00D2FF" />
        <Stop offset="50%" stopColor="#0066FF" />
        <Stop offset="100%" stopColor="#6C3CE9" />
      </SvgLinearGradient>
      <SvgLinearGradient id="nestsuVisor" x1="0%" y1="0%" x2="100%" y2="100%">
        <Stop offset="0%" stopColor="#07132C" />
        <Stop offset="100%" stopColor="#132956" />
      </SvgLinearGradient>
    </Defs>

    {/* Vòng tròn nền Gradient */}
    <SvgCircle cx="24" cy="24" r="22" fill="url(#nestsuBg)" />

    {/* Ăng-ten tín hiệu AI */}
    <Path
      d="M24 8V13"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <SvgCircle cx="24" cy="7.5" r="2.3" fill="#7DF9FF" />

    {/* Khung đầu Robot bo tròn */}
    <Rect
      x="11"
      y="13"
      width="26"
      height="22"
      rx="8.5"
      fill="#FFFFFF"
      fillOpacity={0.96}
    />

    {/* Tai cảm biến hai bên */}
    <Rect x="8" y="20" width="3" height="8" rx="1.5" fill="#7DF9FF" />
    <Rect x="37" y="20" width="3" height="8" rx="1.5" fill="#7DF9FF" />

    {/* Kính Visor tối màu */}
    <Rect x="14.5" y="17.5" width="19" height="11" rx="5.5" fill="url(#nestsuVisor)" />

    {/* Đôi mắt LED phát sáng Cyan */}
    <SvgCircle cx="20" cy="23" r="2.3" fill="#00E5FF" />
    <SvgCircle cx="28" cy="23" r="2.3" fill="#00E5FF" />

    {/* Nụ cười thân thiện */}
    <Path
      d="M20.5 31.2C21.6 32.3 26.4 32.3 27.5 31.2"
      stroke="#0066FF"
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    />
  </Svg>
);

/**
 * Hiệu ứng 3 chấm sóng khi NESTSU đang soạn câu trả lời
 */
const TypingDots: React.FC = () => {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const createBounce = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: -5,
            duration: 240,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 240,
            easing: Easing.in(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.delay(240),
        ])
      );

    const a1 = createBounce(dot1, 0);
    const a2 = createBounce(dot2, 140);
    const a3 = createBounce(dot3, 280);
    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={styles.typingDotsRow}>
      {[dot1, dot2, dot3].map((anim, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.typingDot,
            { transform: [{ translateY: anim }] },
          ]}
        />
      ))}
    </View>
  );
};

export const NestsuChatbot: React.FC<NestsuChatbotProps> = ({ profile }) => {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const isDesktop = winWidth >= 640;
  const isCompactPhone = winWidth < 420;

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [hasUnread, setHasUnread] = useState<boolean>(true);
  const [showGreetingBubble, setShowGreetingBubble] = useState<boolean>(true);
  const [messages, setMessages] = useState<NestsuMessage[]>(() =>
    createInitialNestsuMessages(profile)
  );
  const [inputText, setInputText] = useState<string>('');
  const [inputPlaceholder, setInputPlaceholder] = useState<string>(
    'Nhập Số HĐ, MAC modem hoặc hỏi KPIs...'
  );
  const [pendingIntent, setPendingIntent] = useState<NestsuPendingIntent>(null);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [pendingLabel, setPendingLabel] = useState<string>('NestSu đang xử lý...');
  const [workerHealth, setWorkerHealth] = useState<(NestsuHealthStatus & { checked: boolean })>({
    checked: false,
    online: true,
    mode: 'sheet',
  });

  const scrollRef = useRef<ScrollView | null>(null);
  const inputRef = useRef<TextInput | null>(null);
  const requestSeqRef = useRef<number>(0);
  const panelAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Hiệu ứng nhịp thở nhẹ ở nút nổi góc màn hình
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.07,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  // Chuyển động đóng/mở khung chat
  useEffect(() => {
    Animated.spring(panelAnim, {
      toValue: isOpen ? 1 : 0,
      friction: 8,
      tension: 65,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [isOpen, panelAnim]);

  // Kiểm tra trạng thái online của PC Inside Worker khi mở khung chat (và mỗi 30s khi đang mở)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const checkHealth = async () => {
      const h = await fetchNestsuHealth(profile.email);
      if (active) {
        setWorkerHealth({ ...h, checked: true });
      }
    };
    void checkHealth();
    const timer = setInterval(() => {
      void checkHealth();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOpen, profile.email]);

  const handleOpenChat = () => {
    setIsOpen(true);
    setHasUnread(false);
    setShowGreetingBubble(false);
  };

  const handleCloseChat = () => {
    setIsOpen(false);
  };

  const handleResetConversation = () => {
    requestSeqRef.current += 1;
    setIsTyping(false);
    setPendingIntent(null);
    setInputPlaceholder('Nhập Số HĐ, MAC modem hoặc hỏi KPIs...');
    setMessages(createInitialNestsuMessages(profile));
  };

  const applyReplySideEffects = (reply: {
    suggestedPlaceholder?: string;
    focusInput?: boolean;
    pendingIntent?: NestsuPendingIntent;
  }) => {
    if ('pendingIntent' in reply) {
      setPendingIntent(reply.pendingIntent ?? null);
    }
    if (reply.suggestedPlaceholder) {
      setInputPlaceholder(reply.suggestedPlaceholder);
    }
    if (reply.focusInput) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
    }
  };

  const handleMenuActionPress = async (action: NestsuMenuAction) => {
    if (isTyping) return;
    const userMsg: NestsuMessage = {
      id: `user-act-${Date.now()}`,
      sender: 'user',
      text: `${action.icon} ${action.label}`,
      timestamp: formatChatTime(),
    };

    if (isNestsuAsyncAction(action.actionKey)) {
      const seq = ++requestSeqRef.current;
      setPendingIntent(null);
      setMessages((prev) => [...prev, userMsg]);
      setPendingLabel(getNestsuActionPendingLabel(action.actionKey));
      setIsTyping(true);
      try {
        const reply = await executeNestsuMenuAction(action.actionKey, profile, (label) => {
          if (requestSeqRef.current === seq) setPendingLabel(label);
        });
        if (requestSeqRef.current !== seq) return;
        const botMsg: NestsuMessage = {
          id: `bot-act-${Date.now() + 1}`,
          sender: 'bot',
          text: reply.text,
          tag: reply.tag,
          card: reply.card,
          followUpText: reply.followUpText,
          isError: reply.isError,
          actions: reply.actions,
          actionLayout: reply.actionLayout,
          timestamp: formatChatTime(),
        };
        applyReplySideEffects(reply);
        setMessages((prev) => [...prev, botMsg]);
      } catch {
        if (requestSeqRef.current !== seq) return;
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-act-err-${Date.now()}`,
            sender: 'bot',
            tag: 'NestSu tạm bận',
            isError: true,
            text: action.actionKey.startsWith('bill:run:')
              ? 'NestSu tạm thời chưa tra được cước lúc này. Bạn vui lòng thử lại sau ít phút nhé!'
              : action.actionKey.startsWith('au:run:')
              ? 'NestSu tạm thời chưa lấy được dữ liệu quản lý AU lúc này. Bạn vui lòng thử lại sau ít phút nhé!'
              : 'NestSu tạm thời chưa phản hồi được yêu cầu này. Bạn vui lòng thử lại sau ít phút nhé!',
            timestamp: formatChatTime(),
          },
        ]);
      } finally {
        if (requestSeqRef.current === seq) setIsTyping(false);
      }
      return;
    }

    const reply = resolveNestsuMenuAction(action.actionKey, profile);
    const botMsg: NestsuMessage = {
      id: `bot-act-${Date.now() + 1}`,
      sender: 'bot',
      text: reply.text,
      tag: reply.tag,
      card: reply.card,
      followUpText: reply.followUpText,
      isError: reply.isError,
      actions: reply.actions,
      actionLayout: reply.actionLayout,
      timestamp: formatChatTime(),
    };
    if (!('pendingIntent' in reply)) {
      setPendingIntent(null);
    }
    applyReplySideEffects(reply);
    setMessages((prev) => [...prev, userMsg, botMsg]);
  };

  const handleShowMainMenu = () => {
    if (isTyping) return;
    setPendingIntent(null);
    const reply = resolveNestsuMenuAction('menu:home', profile);
    const botMsg: NestsuMessage = {
      id: `bot-menu-${Date.now()}`,
      sender: 'bot',
      text: reply.text,
      tag: reply.tag,
      actions: reply.actions,
      actionLayout: reply.actionLayout,
      timestamp: formatChatTime(),
    };
    setInputPlaceholder('Nhập Số HĐ, MAC modem hoặc hỏi KPIs...');
    setMessages((prev) => [...prev, botMsg]);
  };

  const handleSend = async (overridePrompt?: string) => {
    const content = (overridePrompt !== undefined ? overridePrompt : inputText).trim();
    if (!content || isTyping) return;

    if (overridePrompt === undefined) {
      setInputText('');
    }

    const userMsg: NestsuMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: content,
      timestamp: formatChatTime(),
    };

    const seq = ++requestSeqRef.current;
    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setPendingLabel(getNestsuPendingLabel(content, pendingIntent));
    setIsTyping(true);

    try {
      const reply = await requestNestsuReply(content, {
        profile,
        history: updatedHistory,
        pendingIntent,
        onProgress: (label) => {
          if (requestSeqRef.current === seq) setPendingLabel(label);
        },
      });
      if (requestSeqRef.current !== seq) return;
      const botMsg: NestsuMessage = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: reply.text,
        tag: reply.tag,
        card: reply.card,
        followUpText: reply.followUpText,
        isError: reply.isError,
        actions: reply.actions,
        actionLayout: reply.actionLayout,
        timestamp: formatChatTime(),
      };
      applyReplySideEffects(reply);
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      if (requestSeqRef.current !== seq) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text: 'NestSu tạm thời chưa phản hồi được yêu cầu này. Bạn vui lòng thử lại nhé!',
          timestamp: formatChatTime(),
        },
      ]);
    } finally {
      if (requestSeqRef.current === seq) setIsTyping(false);
    }
  };

  // Kích thước cửa sổ chat linh hoạt theo màn hình (không bị tràn hoặc che khuất trên Mobile/Web)
  const panelWidth = isDesktop
    ? isExpanded
      ? Math.min(500, winWidth - 40)
      : 390
    : Math.max(280, Math.min(winWidth - 16, 420));

  const panelHeight = isDesktop
    ? isExpanded
      ? Math.min(680, winHeight - 110)
      : Math.min(560, winHeight - 120)
    : Math.max(300, Math.min(500, winHeight - 108));

  const panelScale = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });

  const panelTranslateY = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [28, 0],
  });

  return (
    <View pointerEvents="box-none" style={styles.overlayContainer}>
      {/* ===== KHUNG HỘI THOẠI NESTSU KHI ĐANG MỞ ===== */}
      {isOpen && (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={[
            styles.chatWindowAnchor,
            isDesktop ? styles.anchorDesktop : styles.anchorMobile,
          ]}
        >
          <Animated.View
            style={[
              styles.chatPanel,
              {
                width: panelWidth,
                height: panelHeight,
                opacity: panelAnim,
                transform: [{ scale: panelScale }, { translateY: panelTranslateY }],
              },
            ]}
          >
            {/* 1. HEADER GRADIENT CỦA NESTSU */}
            <LinearGradient
              colors={['#08142E', '#0E2963', '#2A1D6E']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerGradient}
            >
              <View style={styles.headerLeft}>
                <View style={styles.headerAvatarWrap}>
                  <NestsuAvatarSvg size={40} />
                  <View
                    style={[
                      styles.onlineDotHeader,
                      workerHealth.checked &&
                        !workerHealth.online && { backgroundColor: '#F59E0B' },
                    ]}
                  />
                </View>
                <View style={styles.headerTitleCol}>
                  <View style={styles.headerNameRow}>
                    <Text style={styles.headerBrandText}>NESTSU</Text>
                    <View style={styles.aiBadgePill}>
                      <Sparkles size={10} color="#7DF9FF" strokeWidth={2.4} />
                      <Text style={styles.aiBadgeText}>AI</Text>
                    </View>
                  </View>
                  <Text style={styles.headerSubtitleText} numberOfLines={1}>
                    {!workerHealth.checked
                      ? 'Trợ lý NestSu • Đang kết nối...'
                      : workerHealth.online
                      ? 'Trợ lý NestSu • Sẵn sàng hỗ trợ'
                      : 'Trợ lý NestSu • Tạm bận, thử lại sau'}
                  </Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                <TouchableOpacity
                  style={styles.headerIconBtn}
                  onPress={handleResetConversation}
                  activeOpacity={0.75}
                  accessibilityLabel="Làm mới hội thoại NESTSU"
                >
                  <RefreshCw size={15} color="#CBD5E1" strokeWidth={2.2} />
                </TouchableOpacity>

                {isDesktop && (
                  <TouchableOpacity
                    style={styles.headerIconBtn}
                    onPress={() => setIsExpanded((v) => !v)}
                    activeOpacity={0.75}
                    accessibilityLabel="Thay đổi kích thước khung chat"
                  >
                    <Text style={styles.expandBtnLabel}>{isExpanded ? '−' : '+'}</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[styles.headerIconBtn, styles.headerCloseBtn]}
                  onPress={handleCloseChat}
                  activeOpacity={0.75}
                  accessibilityLabel="Thu gọn khung chat NESTSU"
                >
                  <ChevronDown size={18} color="#FFFFFF" strokeWidth={2.4} />
                </TouchableOpacity>
              </View>
            </LinearGradient>

            {/* 2. VÙNG TIN NHẮN */}
            <ScrollView
              ref={scrollRef}
              style={styles.messagesScroll}
              contentContainerStyle={styles.messagesContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() =>
                scrollRef.current?.scrollToEnd({ animated: true })
              }
            >
              {/* Thẻ chào ngắn thân thiện đầu khung chat */}
              <View style={styles.introHeroCard}>
                <LinearGradient
                  colors={['#EFF6FF', '#F5F3FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.introHeroInner}
                >
                  <View style={styles.introHeroBadgeRow}>
                    <Sparkles size={13} color="#0066FF" strokeWidth={2.4} />
                    <Text style={styles.introHeroBadgeText}>
                      TRỢ LÝ AI NESTSU • HỖ TRỢ 24/7
                    </Text>
                  </View>
                  <Text style={styles.introHeroDesc}>
                    Chạm chọn chủ đề bên dưới hoặc gửi trực tiếp Số HĐ, MAC modem hay hỏi KPIs để NestSu hỗ trợ ngay.
                  </Text>
                </LinearGradient>
              </View>

              {messages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.messageRow,
                      isUser ? styles.messageRowUser : styles.messageRowBot,
                    ]}
                  >
                    {!isUser && (
                      <View style={styles.msgBotAvatar}>
                        <NestsuAvatarSvg size={28} />
                      </View>
                    )}

                    <View
                      style={[
                        styles.msgColumn,
                        isUser ? styles.msgColumnUser : styles.msgColumnBot,
                        !isUser && (msg.card || (msg.actions && msg.actions.length > 0)) && styles.msgColumnWide,
                      ]}
                    >
                      {!isUser && msg.tag && (
                        <View style={styles.msgTagRow}>
                          <Text style={styles.msgBotName}>NESTSU</Text>
                          <View style={styles.msgTagChip}>
                            <Text style={styles.msgTagText}>{msg.tag}</Text>
                          </View>
                        </View>
                      )}

                      {isUser ? (
                        <LinearGradient
                          colors={['#0072FF', '#5838E8']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.bubbleBase, styles.bubbleUser]}
                        >
                          <Text style={styles.bubbleTextUser}>{msg.text}</Text>
                        </LinearGradient>
                      ) : msg.card ? (
                        <View style={[styles.bubbleBase, styles.bubbleBot, styles.resultCard]}>
                          <View style={styles.resultHeader}>
                            <Text style={styles.resultTitle} selectable>
                              {msg.card.title}
                            </Text>
                            {!!msg.card.subtitle && (
                              <Text style={styles.resultSubtitle}>{msg.card.subtitle}</Text>
                            )}
                          </View>
                          {msg.card.sections.map((section, sIdx) => {
                            const sectionTitle = msg.card!.sectionTitles?.[sIdx];
                            return (
                              <View
                                key={`sec-${sIdx}`}
                                style={[styles.resultSection, sIdx > 0 && styles.resultSectionDivider]}
                              >
                                {sectionTitle ? (
                                  <Text style={styles.resultSectionIndex}>{sectionTitle}</Text>
                                ) : msg.card!.sections.length > 1 ? (
                                  <Text style={styles.resultSectionIndex}>#{sIdx + 1}</Text>
                                ) : null}
                                {section.map((field, fIdx) => (
                                  <View key={`${sIdx}-${fIdx}-${field.label}`} style={styles.resultRow}>
                                    <Text style={styles.resultLabel}>{field.label}</Text>
                                    <Text
                                      selectable
                                      style={[
                                        styles.resultValue,
                                        field.highlight && styles.resultValueStrong,
                                        field.tone === 'pass' && styles.resultValuePass,
                                        field.tone === 'fail' && styles.resultValueFail,
                                        field.tone === 'muted' && styles.resultValueMuted,
                                      ]}
                                    >
                                      {field.value}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.bubbleBase,
                            styles.bubbleBot,
                            msg.isError && styles.bubbleBotError,
                          ]}
                        >
                          <Text style={styles.bubbleTextBot} selectable>
                            {msg.text}
                          </Text>
                        </View>
                      )}

                      {/* Bong bóng gợi ý nối tiếp hội thoại ngay dưới thẻ kết quả */}
                      {!isUser && msg.card && !!msg.followUpText && (
                        <View style={[styles.bubbleBase, styles.bubbleBot, styles.followUpBubble]}>
                          <Text style={styles.bubbleTextBot} selectable>
                            {msg.followUpText}
                          </Text>
                        </View>
                      )}

                      {/* Các nút gợi ý tương tác theo cấp ngay trong hội thoại */}
                      {!isUser && msg.actions && msg.actions.length > 0 && (
                        <View
                          style={
                            msg.actionLayout === 'grid'
                              ? styles.inlineActionGrid
                              : styles.inlineActionList
                          }
                        >
                          {msg.actions.map((act) =>
                            msg.actionLayout === 'grid' ? (
                              <TouchableOpacity
                                key={act.id}
                                activeOpacity={0.8}
                                disabled={isTyping}
                                onPress={() => void handleMenuActionPress(act)}
                                style={[
                                  styles.actionGridCard,
                                  act.accentBg && { backgroundColor: act.accentBg },
                                  act.accentBorder && { borderColor: act.accentBorder },
                                ]}
                              >
                                <View style={styles.actionGridTop}>
                                  <Text style={styles.actionEmoji}>{act.icon}</Text>
                                  <Text
                                    style={[
                                      styles.actionGridLabel,
                                      act.accentText && { color: act.accentText },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {act.label}
                                  </Text>
                                </View>
                                {Boolean(act.desc) && (
                                  <Text style={styles.actionGridDesc} numberOfLines={2}>
                                    {act.desc}
                                  </Text>
                                )}
                              </TouchableOpacity>
                            ) : (
                              <TouchableOpacity
                                key={act.id}
                                activeOpacity={0.8}
                                disabled={isTyping}
                                onPress={() => void handleMenuActionPress(act)}
                                style={styles.actionListRow}
                              >
                                <Text style={styles.actionEmoji}>{act.icon}</Text>
                                <View style={styles.actionListTextCol}>
                                  <Text style={styles.actionListLabel}>{act.label}</Text>
                                  {Boolean(act.desc) && (
                                    <Text style={styles.actionListDesc} numberOfLines={2}>
                                      {act.desc}
                                    </Text>
                                  )}
                                </View>
                                <ChevronRight size={15} color="#94A3B8" strokeWidth={2.2} />
                              </TouchableOpacity>
                            )
                          )}
                        </View>
                      )}

                      <View
                        style={[
                          styles.msgMetaRow,
                          isUser && { justifyContent: 'flex-end' },
                        ]}
                      >
                        <Text style={styles.msgTimeText}>{msg.timestamp}</Text>
                        {isUser && (
                          <Check
                            size={12}
                            color="#0072FF"
                            strokeWidth={2.5}
                            style={{ marginLeft: 3 }}
                          />
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}

              {/* Hiệu ứng NESTSU đang nhập phản hồi */}
              {isTyping && (
                <View style={[styles.messageRow, styles.messageRowBot]}>
                  <View style={styles.msgBotAvatar}>
                    <NestsuAvatarSvg size={28} />
                  </View>
                  <View style={[styles.bubbleBase, styles.bubbleBot, styles.typingBubble]}>
                    <TypingDots />
                    <Text style={styles.typingLabelText}>{pendingLabel}</Text>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* 3. THANH NHẬP TIN NHẮN (kèm nút mở nhanh Menu chính, bỏ dải chip tràn bên dưới) */}
            <View style={styles.composerArea}>
              <View style={styles.composerInputBox}>
                <TouchableOpacity
                  onPress={handleShowMainMenu}
                  disabled={isTyping}
                  activeOpacity={0.75}
                  style={styles.menuShortcutBtn}
                  accessibilityLabel="Mở Menu gợi ý NestSu"
                >
                  <LayoutGrid size={16} color="#0066FF" strokeWidth={2.2} />
                </TouchableOpacity>

                <TextInput
                  ref={inputRef}
                  style={styles.composerInput}
                  placeholder={inputPlaceholder}
                  placeholderTextColor="#94A3B8"
                  value={inputText}
                  onChangeText={setInputText}
                  editable={!isTyping}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  onSubmitEditing={() => void handleSend()}
                  onKeyPress={(e: any) => {
                    if (
                      Platform.OS === 'web' &&
                      e?.nativeEvent?.key === 'Enter' &&
                      !e?.nativeEvent?.shiftKey
                    ) {
                      if (typeof e.preventDefault === 'function') {
                        e.preventDefault();
                      }
                      void handleSend();
                    }
                  }}
                />

                <TouchableOpacity
                  disabled={!inputText.trim() || isTyping}
                  onPress={() => void handleSend()}
                  activeOpacity={0.85}
                  accessibilityLabel="Gửi tin nhắn tới NESTSU"
                >
                  <LinearGradient
                    colors={
                      inputText.trim() && !isTyping
                        ? ['#00C6FF', '#0072FF', '#6C3CE9']
                        : ['#E2E8F0', '#CBD5E1']
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.sendBtn}
                  >
                    <Send
                      size={16}
                      color={inputText.trim() && !isTyping ? '#FFFFFF' : '#94A3B8'}
                      strokeWidth={2.4}
                    />
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      )}

      {/* ===== NÚT CHATBOT NỔI "NESTSU" Ở GÓC DƯỚI BÊN PHẢI MÀN HÌNH ===== */}
      {!isOpen && (
        <View
          style={[
            styles.launcherCornerWrap,
            isCompactPhone && styles.launcherCornerWrapCompact,
          ]}
          pointerEvents="box-none"
        >
          {/* Bong bóng lời chào nhỏ cạnh nút nổi (ẩn trên màn hình rất hẹp để không che nội dung) */}
          {showGreetingBubble && !isCompactPhone && (
            <View
              style={[
                styles.greetingTooltip,
                { maxWidth: Math.min(200, Math.max(130, winWidth - 190)) },
              ]}
            >
              <TouchableOpacity
                onPress={handleOpenChat}
                activeOpacity={0.85}
                style={styles.greetingTextWrap}
              >
                <Text style={styles.greetingTitle}>Trợ lý NESTSU 👋</Text>
                <Text style={styles.greetingSub}>Chạm để mở khung trò chuyện</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowGreetingBubble(false)}
                style={styles.greetingCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={13} color="#64748B" strokeWidth={2.4} />
              </TouchableOpacity>
            </View>
          )}

          {/* Nút bấm chính NESTSU */}
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <TouchableOpacity
              onPress={handleOpenChat}
              activeOpacity={0.88}
              accessibilityLabel="Mở chatbot NESTSU"
              style={styles.launcherShadowWrap}
            >
              <LinearGradient
                colors={['#09183A', '#0062E6', '#6C3CE9']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.launcherPill,
                  isCompactPhone && styles.launcherPillCompact,
                ]}
              >
                <View style={styles.launcherAvatarWrap}>
                  <NestsuAvatarSvg size={isCompactPhone ? 30 : 36} />
                  <View style={styles.launcherOnlineDot} />
                </View>

                <View style={styles.launcherTextCol}>
                  <View style={styles.launcherNameRow}>
                    <Text
                      style={[
                        styles.launcherBrandName,
                        isCompactPhone && { fontSize: 12 },
                      ]}
                    >
                      NESTSU
                    </Text>
                    <Sparkles size={10} color="#7DF9FF" strokeWidth={2.4} />
                  </View>
                  {!isCompactPhone && (
                    <Text style={styles.launcherSubLabel}>AI Chatbot</Text>
                  )}
                </View>

                {hasUnread && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>1</Text>
                  </View>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 25,
  },
  // Vị trí nút nổi góc dưới bên phải (nằm ngay trên thanh Bottom Navigation)
  launcherCornerWrap: {
    position: 'absolute',
    right: 16,
    bottom: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  launcherCornerWrapCompact: {
    right: 10,
    bottom: 72,
    gap: 6,
  },
  greetingTooltip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 9,
    paddingLeft: 13,
    paddingRight: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    shadowColor: '#0B1736',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 8,
    maxWidth: 210,
  },
  greetingTextWrap: {
    flexShrink: 1,
    paddingRight: 6,
  },
  greetingTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  greetingSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  greetingCloseBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  launcherShadowWrap: {
    borderRadius: 30,
    shadowColor: '#0051FF',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  launcherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingLeft: 9,
    paddingRight: 16,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(125, 249, 255, 0.45)',
    gap: 9,
  },
  launcherPillCompact: {
    paddingVertical: 6,
    paddingLeft: 7,
    paddingRight: 12,
    gap: 6,
  },
  launcherAvatarWrap: {
    position: 'relative',
  },
  launcherOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#09183A',
  },
  launcherTextCol: {
    justifyContent: 'center',
  },
  launcherNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  launcherBrandName: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  launcherSubLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#BAE6FD',
    marginTop: -1,
  },
  unreadBadge: {
    position: 'absolute',
    top: -5,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },

  // Khung cửa sổ chat mở rộng
  chatWindowAnchor: {
    position: 'absolute',
  },
  anchorDesktop: {
    right: 22,
    bottom: 82,
  },
  anchorMobile: {
    right: 8,
    bottom: 70,
  },
  chatPanel: {
    backgroundColor: '#F8FAFC',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#09152E',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 20,
  },

  // Header
  headerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  headerAvatarWrap: {
    position: 'relative',
  },
  onlineDotHeader: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#0A1938',
  },
  headerTitleCol: {
    flex: 1,
  },
  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBrandText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  aiBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0, 210, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(125, 249, 255, 0.4)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7DF9FF',
    letterSpacing: 0.5,
  },
  headerSubtitleText: {
    fontSize: 11.5,
    color: '#93C5FD',
    marginTop: 2,
    fontWeight: '500',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCloseBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  expandBtnLabel: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 18,
  },

  // Messages list
  messagesScroll: {
    flex: 1,
    backgroundColor: '#F4F7FE',
  },
  messagesContent: {
    padding: 14,
    paddingBottom: 10,
    gap: 12,
  },
  introHeroCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    marginBottom: 4,
  },
  introHeroInner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  introHeroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  introHeroBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0055D4',
    letterSpacing: 0.5,
  },
  introHeroDesc: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  messageRowBot: {
    justifyContent: 'flex-start',
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  msgBotAvatar: {
    marginBottom: 16,
  },
  msgColumn: {
    maxWidth: '84%',
  },
  msgColumnWide: {
    width: '88%',
    maxWidth: '88%',
  },
  msgColumnBot: {
    alignItems: 'flex-start',
  },
  msgColumnUser: {
    alignItems: 'flex-end',
  },
  msgTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
    marginLeft: 2,
  },
  msgBotName: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E3A8A',
    letterSpacing: 0.5,
  },
  msgTagChip: {
    backgroundColor: '#E0F2FE',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  msgTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0369A1',
  },
  bubbleBase: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleBot: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  bubbleUser: {
    borderBottomRightRadius: 5,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  bubbleTextBot: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: '#1E293B',
  },
  bubbleTextUser: {
    fontSize: 13.5,
    lineHeight: 19.5,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  bubbleBotError: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FED7AA',
  },
  followUpBubble: {
    marginTop: 7,
    width: '100%',
    backgroundColor: '#F8FAFF',
    borderColor: '#BFDBFE',
  },
  resultCard: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    overflow: 'hidden',
    width: '100%',
    minWidth: 240,
  },
  resultHeader: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#EFF6FF',
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
  },
  resultTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  resultSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: '#64748B',
  },
  resultSection: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  resultSectionDivider: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  resultSectionIndex: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7C3AED',
    marginBottom: 4,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 3.5,
    gap: 8,
  },
  resultLabel: {
    width: 112,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  resultValue: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F172A',
    lineHeight: 17,
  },
  resultValueStrong: {
    fontWeight: '800',
    color: '#0050C8',
  },
  resultValuePass: {
    color: '#15803D',
    fontWeight: '700',
  },
  resultValueFail: {
    color: '#DC2626',
    fontWeight: '700',
  },
  resultValueMuted: {
    color: '#64748B',
    fontStyle: 'italic',
  },
  msgMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    paddingHorizontal: 3,
  },
  msgTimeText: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '500',
  },

  // Typing indicator
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
  },
  typingDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typingDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
    backgroundColor: '#0072FF',
  },
  typingLabelText: {
    fontSize: 11.5,
    color: '#64748B',
    fontStyle: 'italic',
  },

  // Nút gợi ý tương tác theo cấp ngay trong hội thoại
  inlineActionGrid: {
    marginTop: 8,
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 7,
  },
  actionGridCard: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  actionGridTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionEmoji: {
    fontSize: 15,
  },
  actionGridLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  actionGridDesc: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 14,
  },
  inlineActionList: {
    marginTop: 8,
    width: '100%',
    gap: 6,
  },
  actionListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 9,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  actionListTextCol: {
    flex: 1,
    minWidth: 0,
  },
  actionListLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  actionListDesc: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
    lineHeight: 15,
  },

  // Composer
  composerArea: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  composerInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingLeft: 6,
    paddingRight: 5,
    paddingVertical: 4,
    gap: 7,
  },
  menuShortcutBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 7,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
