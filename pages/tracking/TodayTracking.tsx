/**
 * TodayTracking (오늘의 트래킹)
 *
 * MainPage 일러스트의 세잎클로버(우하단) 터치 시 뜨는 팝업.
 * Figma "오늘의 트래킹" 섹션(node 6:515) 기준. 353 x 520 카드.
 *
 * 상단 X(닫기) / 제목 / 완료 버튼 + 날짜, 10개 탭. 탭 바는 좌우로 자유롭게 스크롤되고,
 * 탭을 눌러 선택했을 때만 아래 내용이 바뀜 (아래 내용은 위아래로 스크롤):
 *   생체건강 · 생활습관 · 감정 · 에너지 상태 · 자기인식 · 사회활동 여가 · 디지털 집중 · 환경 · 북트래커 · 가계부
 *
 * 날짜를 누르면 달력 팝업(Figma 64:1893)이 떠서 기록할 날짜를 바꿀 수 있음 (오늘 이후는 선택 불가).
 *
 * 입력값은 전부 컴포넌트 내부 state(data)에 모아 두고, "완료"를 누르면 onComplete(data, date)로 넘김.
 * (서버 연동 전이라 저장은 부모 쪽에서 처리)
 */

import React, { createContext, useContext, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Pressable,
  LayoutChangeEvent,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts } from '../../components/tiny-ui/theme';
import ClearIcon from '../../assets/images/tracking/clear-x.svg';
import ChevronIcon from '../../assets/images/tracking/chevron.svg';
import CloseIcon from '../../assets/images/tracking/close-x.svg';
import SelectBubble from '../../assets/images/tracking/select-bubble.svg';

const CARD_WIDTH = 353;
const CARD_HEIGHT = 520;
const HEADER_HEIGHT = 91;
const TAB_HEIGHT = 43;
const TAB_ITEM_WIDTH = 113; // 탭 라벨 폭(86) + 간격(27)
const TAB_BAR_PADDING = 1;
const PAGE_HEIGHT = CARD_HEIGHT - HEADER_HEIGHT - TAB_HEIGHT;

const SLIDER_MAX = 5;
const SLIDER_KNOB = 16;
const RADIO_OFF = '#E0E0E0'; // 미선택 라디오 (Figma Ellipse 2223)
const DIM = 'rgba(0, 0, 0, 0.4)'; // 책 제목 입력 시 뒤 배경 (Figma #00000066)

type Value = number | string | string[];
type Data = Record<string, Value>;

/** 각 탭 페이지가 받는 공용 props */
type PageProps = {
  data: Data;
  set: (key: string, value: Value) => void;
};

const TABS = [
  { key: 'bio', label: '생체건강' },
  { key: 'habit', label: '생활습관' },
  { key: 'emotion', label: '감정' },
  { key: 'energy', label: '에너지 상태' },
  { key: 'self', label: '자기인식' },
  { key: 'leisure', label: '사회활동 여가' },
  { key: 'digital', label: '디지털 집중' },
  { key: 'env', label: '환경' },
  { key: 'book', label: '북트래커' },
  { key: 'ledger', label: '가계부' },
] as const;

// 2열 그리드에 행 순서(왼쪽, 오른쪽, 왼쪽, …)대로 흘러가므로 Figma 화면 배치에 맞춰 나열
const WEATHER_OPTIONS = ['바람 심함', '맑음', '구름 있음', '흐림', '여우비', '비', '천둥번개', '눈'];
const LEISURE_OPTIONS = ['취미, 오락', '휴식', '관계, 사회참여', '운동', '자기계발, 배움', '기타'];
// 가계부 섹션 항목 (Figma 위→아래 순서 그대로)
const VARIABLE_ITEMS = ['생활비', '비상지출', '절약가능', '관계비용', '특별 소비'];
const INVEST_ITEMS = [
  '현금, CMA', '국내 주식', 'ETF', '채권', '코인, 크립토', '고위험 투자',
  '예적금', '해외 주식', '배당 투자', '금, 원자재', '연금, 노후', '부동산',
];
const SAVING_ITEMS = [
  '비상금', '취미', '전자기기', '연애, 기념일', '자동차, 이동', '투자 종잣돈',
  '여행', '자기개발', '건강', '독립, 이사', '꿈, 목표', '기타 저축',
];

function formatKoreanDate(d: Date): string {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const CAL_WEEKDAY_W = 44; // 요일 글자 16 + 간격 28 (Figma)
const CAL_CELL_W = 43; // 날짜 원 간격 (Figma: x=16, 59, 102 …)
const CAL_CELL_H = 51; // 날짜 행 간격 (Figma)
const CAL_CIRCLE = 29;
const CAL_GRID_TOP = 118; // 달력 상자 기준 첫 주 칸 top (첫 원 top 129)
const CAL_GRID_LEFT = 9.5; // (320 - 43*7) / 2 → 첫 원 left 16
const CAL_BUBBLE_W = 57; // select-bubble.svg (그림자 포함)
const CAL_BUBBLE_H = 43;

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

/** 해당 월을 7칸씩 끊은 주 배열. 1일 앞/말일 뒤 빈칸은 null */
function buildMonthRows(year: number, month: number): (number | null)[][] {
  const firstDow = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(firstDow).fill(null),
    ...Array.from({ length: lastDate }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * 날짜 선택 달력 (Figma node 87:1161 기본 / 87:1408 다른 날짜 선택).
 *  - 오늘 이전(기록 가능한 날): 회색 원 + 흰 숫자 / 오늘 이후: 연회색 숫자, 선택 불가
 *  - 날짜를 누르면 연두 원 + 검정 숫자로 표시되고, 현재 날짜와 다르면 위에 "선택" 말풍선이 뜸
 *  - 말풍선을 누르면 그 날짜로 변경 후 닫힘 / 좌상단 X 또는 배경을 누르면 변경 없이 닫힘
 */
function CalendarPopup({
  value,
  onSelect,
  onClose,
}: {
  value: Date;
  onSelect: (d: Date) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState({ year: value.getFullYear(), month: value.getMonth() });
  const [pending, setPending] = useState(value);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const rows = buildMonthRows(view.year, view.month);
  const moveMonth = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  // "선택" 말풍선 위치: 보고 있는 달에 고른 날짜(현재 날짜와 다를 때)가 있으면 그 칸 위
  let bubble: { left: number; top: number } | null = null;
  if (
    !isSameDay(pending, value) &&
    pending.getFullYear() === view.year &&
    pending.getMonth() === view.month
  ) {
    const idx = new Date(view.year, view.month, 1).getDay() + pending.getDate() - 1;
    const circleLeft = CAL_GRID_LEFT + (idx % 7) * CAL_CELL_W + (CAL_CELL_W - CAL_CIRCLE) / 2;
    const circleTop = CAL_GRID_TOP + Math.floor(idx / 7) * CAL_CELL_H + (CAL_CELL_H - CAL_CIRCLE) / 2;
    // Figma: 말풍선(그림자 포함 57x43)은 원보다 14 왼쪽, 41 위
    bubble = { left: circleLeft - 14, top: circleTop - 41 };
  }

  return (
    <View style={styles.calDim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.calBox}>
        <TouchableOpacity
          style={styles.calClose}
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <CloseIcon width={18} height={18} />
        </TouchableOpacity>

        <View style={styles.calHeader}>
          <TouchableOpacity
            style={styles.calArrow}
            onPress={() => moveMonth(-1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ChevronIcon width={15.5} height={8.5} style={styles.calArrowLeft} />
          </TouchableOpacity>
          <Text style={styles.calTitle}>{`${view.year}년 ${view.month + 1}월`}</Text>
          <TouchableOpacity
            style={styles.calArrow}
            onPress={() => moveMonth(1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ChevronIcon width={15.5} height={8.5} style={styles.calArrowRight} />
          </TouchableOpacity>
        </View>

        <View style={styles.calWeekRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={styles.calWeekday}>
              {w}
            </Text>
          ))}
        </View>
        <View style={styles.calDivider} />

        <View style={styles.calGrid}>
          {rows.map((row, ri) => (
            <View key={ri} style={styles.calRow}>
              {row.map((day, ci) => {
                if (day === null) return <View key={ci} style={styles.calCell} />;
                const date = new Date(view.year, view.month, day);
                if (date > today) {
                  return (
                    <View key={ci} style={styles.calCell}>
                      <Text style={[styles.calDay, styles.calDayFuture]}>{day}</Text>
                    </View>
                  );
                }
                const selected = isSameDay(date, pending);
                return (
                  <TouchableOpacity
                    key={ci}
                    style={styles.calCell}
                    activeOpacity={0.7}
                    onPress={() => setPending(date)}
                  >
                    <View style={[styles.calCircle, selected && styles.calCircleSelected]} />
                    <Text style={[styles.calDay, selected && styles.calDaySelected]}>{day}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        {bubble && (
          <TouchableOpacity
            style={[styles.calBubble, bubble]}
            activeOpacity={0.8}
            onPress={() => onSelect(pending)}
          >
            <SelectBubble width={CAL_BUBBLE_W} height={CAL_BUBBLE_H} style={StyleSheet.absoluteFill} />
            <Text style={styles.calBubbleText}>선택</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

/* ───────────────────────── 공용 입력 요소 ───────────────────────── */

/** 0~5 슬라이더. 트랙의 원하는 단계를 탭해서 값 변경. */
function Slider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [width, setWidth] = useState(0);
  const span = Math.max(width - SLIDER_KNOB, 0);
  // 값이 0이어도 왼쪽 끝에 16px 연두 원(노브)이 보이도록 항상 노브 폭 이상
  const fillWidth = SLIDER_KNOB + (span * value) / SLIDER_MAX;

  return (
    <View style={styles.sliderRow}>
      <View
        style={styles.sliderTrack}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      >
        <View style={[styles.sliderFill, { width: fillWidth }]} />
        <View style={[styles.sliderKnob, { left: fillWidth - 10 }]} />
        {Array.from({ length: SLIDER_MAX - value }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.sliderDot,
              { left: SLIDER_KNOB / 2 + (span * (value + i + 1)) / SLIDER_MAX - 2 },
            ]}
          />
        ))}
        {/* 0~5 각 단계 위치에 탭 영역을 배치. 제스처 responder를 쓰지 않아 스크롤과 충돌하지 않음 */}
        {span > 0 &&
          Array.from({ length: SLIDER_MAX + 1 }).map((_, k) => {
            const zone = span / SLIDER_MAX;
            const center = SLIDER_KNOB / 2 + zone * k;
            return (
              <Pressable
                key={k}
                style={[styles.sliderZone, { left: center - zone / 2, width: zone }]}
                onPress={() => onChange(k)}
              />
            );
          })}
      </View>
      <Text style={styles.sliderValue}>{value}</Text>
    </View>
  );
}

function SliderField({
  label,
  dataKey,
  data,
  set,
}: { label: string; dataKey: string } & PageProps) {
  const value = typeof data[dataKey] === 'number' ? (data[dataKey] as number) : 0;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Slider value={value} onChange={(v) => set(dataKey, v)} />
      </View>
    </View>
  );
}

/** 라벨 + 숫자 직접 입력 + 단위 */
function InputRow({
  label,
  unit,
  dataKey,
  data,
  set,
  labelNode,
  large,
  compact,
}: {
  label?: string;
  unit: string;
  dataKey: string;
  labelNode?: React.ReactNode;
  /** 두 줄 라벨용 행 레이아웃 + 값 SemiBold (사회활동 여가 > SNS 사용 시간) */
  large?: boolean;
  /** 14px 라벨/값/단위 (가계부 항목 행). 기본은 Figma 기준 16px */
  compact?: boolean;
} & PageProps) {
  const value = typeof data[dataKey] === 'string' ? (data[dataKey] as string) : '';
  // 평소에는 가벼운 Text로 보여 주고, 탭했을 때만 TextInput으로 교체.
  // (가계부 섹션을 펼칠 때 TextInput 수십 개가 한꺼번에 생성되면 UI가 잠깐 멈춰 스크롤이 먹통이 됨)
  const [editing, setEditing] = useState(false);
  // 입력된 값 스타일(연두·굵게). 편집 중 TextInput에는 값 유무와 상관없이 항상 이 스타일을 고정으로 줌.
  // 값에 따라 스타일을 바꾸면 첫 글자가 기본색(검정)으로 먼저 그려지고 리렌더 후에야 연두로 바뀌어 깜빡임이 보임.
  const baseStyle = [styles.input, compact && styles.textCompact];
  const filledStyle = [...baseStyle, styles.inputFilled, large && styles.inputFilledLarge];
  const emptyStyle = [...baseStyle, styles.inputPlaceholder];

  return (
    <View style={[styles.row, large && styles.rowLarge]}>
      {labelNode ?? <Text style={[styles.label, compact && styles.textCompact]}>{label}</Text>}
      <View style={[styles.inputWrap, large && styles.inputWrapLarge]}>
        {editing ? (
          // placeholder를 두면 굵은 연두 스타일로 보이므로 편집 중엔 커서만 표시
          <TextInput
            style={filledStyle}
            value={value}
            onChangeText={(t) => set(dataKey, t)}
            onBlur={() => setEditing(false)}
            keyboardType="numeric"
            autoFocus
          />
        ) : (
          <Pressable style={styles.inputTouch} onPress={() => setEditing(true)}>
            <Text style={value === '' ? emptyStyle : filledStyle}>
              {value === '' ? '입력하기' : value}
            </Text>
          </Pressable>
        )}
        <Text style={[styles.unit, compact && styles.textCompact]}>{unit}</Text>
      </View>
    </View>
  );
}

/** 연두색 원 + 플러스 아이콘 (북트래커 책 추가, 가계부 항목 추가 공용) */
function PlusIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30" fill="none">
      <Path d="M15 29A14 14 0 1 0 15 1a14 14 0 0 0 0 28Z" stroke={colors.olive} strokeWidth={2} />
      <Path d="M15 9v12M9 15h12" stroke={colors.olive} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function Radio({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.radio, selected && styles.radioSelected]}>
      {selected && <View style={styles.radioDot} />}
    </View>
  );
}

/** 2열 라디오/체크 그리드. multi면 여러 개 선택 가능. */
function ChipGrid({
  options,
  selected,
  multi,
  onChange,
  gridStyle,
  columnStyles,
}: {
  options: string[];
  selected: string[];
  multi?: boolean;
  onChange: (next: string[]) => void;
  gridStyle?: StyleProp<ViewStyle>;
  /** [왼쪽 열, 오른쪽 열] 칩 스타일 */
  columnStyles?: [StyleProp<ViewStyle>, StyleProp<ViewStyle>];
}) {
  const toggle = (opt: string) => {
    if (multi) {
      onChange(selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt]);
    } else {
      onChange([opt]);
    }
  };

  return (
    <View style={[styles.chipGrid, gridStyle]}>
      {options.map((opt, i) => (
        <TouchableOpacity
          key={opt}
          style={[styles.chip, columnStyles?.[i % 2]]}
          activeOpacity={0.7}
          onPress={() => toggle(opt)}
        >
          <Radio selected={selected.includes(opt)} />
          <Text style={styles.chipLabel} numberOfLines={1}>
            {opt}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function asList(v: Value | undefined): string[] {
  return Array.isArray(v) ? v : [];
}

/* ───────────────────────── 탭 페이지 ───────────────────────── */

function BioPage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <View style={styles.card}>
        <InputRow label="수면 시간" unit="시간" dataKey="habit.sleepHours" {...p} />
      </View>
      <SliderField label="수면 만족도" dataKey="habit.sleepSatisfaction" {...p} />
      <SliderField label={'컨디션\n/ 피로도'} dataKey="habit.condition" {...p} />

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.sliderLabel}>{'생리 양\n/주기 체크'}</Text>
          <Slider
            value={typeof data['habit.period'] === 'number' ? (data['habit.period'] as number) : 0}
            onChange={(v) => set('habit.period', v)}
          />
        </View>
        <View style={styles.periodOptions}>
          <ChipGrid
            options={['배란일', '가임기']}
            multi
            selected={asList(data['habit.periodType'])}
            onChange={(v) => set('habit.periodType', v)}
          />
        </View>
      </View>
    </>
  );
}

function HabitPage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <SliderField label="물 섭취" dataKey="habit.water" {...p} />
      <SliderField label="카페인 섭취" dataKey="habit.caffeine" {...p} />
      <SliderField label="음주" dataKey="habit.alcohol" {...p} />
      <SliderField label="운동" dataKey="habit.exercise" {...p} />
      <SliderField label={'식단 구성\n만족도'} dataKey="habit.diet" {...p} />
      <View style={styles.card}>
        <InputRow label="걸음수" unit="걸음" dataKey="habit.steps" {...p} />
      </View>
    </>
  );
}

function EmotionPage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <SliderField label="행복도" dataKey="self.happiness" {...p} />
      <SliderField label="우울지수" dataKey="self.depression" {...p} />
      <SliderField label="불안감" dataKey="self.anxiety" {...p} />
      <SliderField label="스트레스" dataKey="self.stress" {...p} />
      <SliderField label="외로움" dataKey="self.loneliness" {...p} />
    </>
  );
}

function EnergyPage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <SliderField label="에너지 점수" dataKey="habit.energy" {...p} />
      <SliderField label="집중력" dataKey="self.focus" {...p} />
      <SliderField label="피곤함" dataKey="self.tired" {...p} />
      <SliderField label="무기력" dataKey="self.lethargy" {...p} />
    </>
  );
}

function SelfPage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <SliderField label="오늘 충만도" dataKey="leisure.fulfillment" {...p} />
      <SliderField label="오늘 만족도" dataKey="leisure.satisfaction" {...p} />
      <SliderField label="여가 만족도" dataKey="leisure.leisureSatisfaction" {...p} />
      <SliderField label="자기효능감" dataKey="leisure.efficacy" {...p} />
    </>
  );
}

function LeisurePage({ data, set }: PageProps) {
  const p = { data, set };
  return (
    <>
      <View style={[styles.card, styles.leisureSnsCard]}>
        <InputRow
          labelNode={<Text style={styles.leisureLabel}>{'SNS 사용 시간\n목표 체크'}</Text>}
          unit="시간"
          dataKey="leisure.snsHours"
          large
          {...p}
        />
      </View>

      <View style={[styles.card, styles.gridCard]}>
        <View style={[styles.row, styles.gridRow]}>
          <Text style={[styles.leisureLabel, styles.gridLabel]}>{'여가 항목\n구분'}</Text>
          <ChipGrid
            options={LEISURE_OPTIONS}
            selected={asList(data['leisure.category'])}
            onChange={(v) => set('leisure.category', v)}
            gridStyle={styles.gridTwoCol}
            columnStyles={[styles.gridColLeft, styles.gridColRight]}
          />
        </View>
      </View>
    </>
  );
}

function DigitalPage({ data, set }: PageProps) {
  const goals = [
    { key: 'digital.screen', label: '스크린타임' },
    { key: 'digital.work', label: '작업 시간' },
    { key: 'digital.study', label: '공부 시간' },
  ];
  return (
    <>
      {goals.map((g) => (
        <View key={g.key} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.goalLabel}>
              <Text style={styles.goalTag}>목표</Text>
              <Text style={[styles.label, styles.goalText]}>{g.label}</Text>
            </View>
            <View style={styles.goalChoices}>
              {['달성', '미달성'].map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={styles.chipInline}
                  activeOpacity={0.7}
                  onPress={() => set(g.key, opt)}
                >
                  <Radio selected={data[g.key] === opt} />
                  <Text style={styles.chipLabel}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      ))}
    </>
  );
}

function EnvPage({ data, set }: PageProps) {
  return (
    <>
      <View style={[styles.card, styles.gridCard]}>
        <View style={[styles.row, styles.gridRow]}>
          <Text style={[styles.leisureLabel, styles.gridLabel, styles.weatherLabel]}>날씨</Text>
          <ChipGrid
            options={WEATHER_OPTIONS}
            selected={asList(data['env.weather'])}
            onChange={(v) => set('env.weather', v)}
            gridStyle={styles.gridTwoCol}
            columnStyles={[styles.gridColLeft, styles.gridColRight]}
          />
        </View>
      </View>
      <View style={styles.card}>
        <InputRow label="기온" unit="℃" dataKey="env.temperature" data={data} set={set} />
      </View>
    </>
  );
}

type Book = { id: number; title: string; genre?: string };

/**
 * 책 제목 입력 바(Figma node 6:3287 / 6:3394)를 여는 함수.
 * 바는 페이지 ScrollView 밖(카드 최상단)에 떠야 해서 본체(TodayTracking)가 렌더하고, 북트래커는 context로 요청만 함.
 */
const BookTitleInputContext = createContext<(onSubmit: (title: string) => void) => void>(() => {});

/** 어두운 배경 위 [흰 입력칸(+지우기 X) | 취소] 바. return 키로 추가, 취소/배경 탭으로 닫기 */
function BookTitleBar({
  onSubmit,
  onCancel,
}: {
  onSubmit: (title: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState('');

  const submit = () => {
    const title = draft.trim();
    if (title) onSubmit(title);
    onCancel();
  };

  return (
    <View style={styles.dim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
      <View style={styles.titleBar}>
        <View style={styles.titleField}>
          <TextInput
            style={styles.titleInput}
            value={draft}
            onChangeText={setDraft}
            placeholder="책 제목을 입력해 주세요."
            placeholderTextColor={colors.black}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          {draft !== '' && (
            <TouchableOpacity
              style={styles.titleClear}
              onPress={() => setDraft('')}
              hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }}
            >
              <ClearIcon width={12} height={12} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.titleCancel} onPress={onCancel} activeOpacity={0.8}>
          <Text style={styles.titleCancelText}>취소</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function BookPage({ data, set }: PageProps) {
  const [books, setBooks] = useState<Book[]>([]);
  const openTitleInput = useContext(BookTitleInputContext);

  const addBook = () =>
    openTitleInput((title) => setBooks((prev) => [...prev, { id: Date.now(), title }]));

  return (
    <>
      {books.map((b) => (
        <View key={b.id} style={styles.card}>
          <View style={styles.bookTitleRow}>
            <Text style={styles.bookTitle} numberOfLines={1}>{`<${b.title}>`}</Text>
            {b.genre ? <Text style={styles.bookGenre}>{b.genre}</Text> : null}
          </View>
          <InputRow
            label="오늘 읽은 쪽 수"
            unit="쪽"
            dataKey={`book.${b.id}.pages`}
            data={data}
            set={set}
          />
        </View>
      ))}

      <TouchableOpacity
        style={styles.addBook}
        activeOpacity={0.7}
        onPress={addBook}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <PlusIcon size={30} />
      </TouchableOpacity>
    </>
  );
}

/** 가계부 섹션: 헤더의 + 버튼을 누르면 모든 항목(입력하기 / 원)이 펼쳐지고, 다시 누르면 접힘 */
function LedgerSection({
  title,
  items,
  sectionKey,
  data,
  set,
}: {
  title: string;
  items: string[];
  sectionKey: string;
} & PageProps) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setOpen((v) => !v)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <PlusIcon size={19} />
        </TouchableOpacity>
      </View>

      {open &&
        items.map((item) => (
          <View key={item} style={styles.itemRow}>
            <InputRow
              label={item}
              unit="원"
              dataKey={`${sectionKey}.amount.${item}`}
              compact
              data={data}
              set={set}
            />
          </View>
        ))}
    </View>
  );
}

function LedgerPage({ data, set }: PageProps) {
  return (
    <>
      <SliderField label={'하루 소비\n만족도'} dataKey="ledger.satisfaction" data={data} set={set} />
      <LedgerSection title="변동지출" items={VARIABLE_ITEMS} sectionKey="ledger.variable" data={data} set={set} />
      <LedgerSection title="투자 내역" items={INVEST_ITEMS} sectionKey="ledger.invest" data={data} set={set} />
      <LedgerSection title="저축 내역" items={SAVING_ITEMS} sectionKey="ledger.saving" data={data} set={set} />
    </>
  );
}

const PAGES: Record<(typeof TABS)[number]['key'], React.ComponentType<PageProps>> = {
  bio: BioPage,
  habit: HabitPage,
  emotion: EmotionPage,
  energy: EnergyPage,
  self: SelfPage,
  leisure: LeisurePage,
  digital: DigitalPage,
  env: EnvPage,
  book: BookPage,
  ledger: LedgerPage,
};

/* ───────────────────────── 본체 ───────────────────────── */

type Props = {
  onClose?: () => void;
  /** 완료 버튼 → 입력값과 기록할 날짜(헤더에서 선택한 날짜) 전달 (이후 onClose 호출) */
  onComplete?: (data: Data, date: Date) => void;
};

export default function TodayTracking({ onClose, onComplete }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [data, setData] = useState<Data>({});
  const [date, setDate] = useState(() => new Date());
  const [calendarVisible, setCalendarVisible] = useState(false);
  const tabRef = useRef<ScrollView>(null);
  // 트래킹할 날짜 (헤더 날짜를 눌러 달력에서 변경)
  const [date, setDate] = useState(() => new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  // 책 제목 입력 바가 열려 있으면 제출 콜백을 들고 있음 (null이면 닫힘)
  const [titleSubmit, setTitleSubmit] = useState<((title: string) => void) | null>(null);
  // setState에 함수를 그대로 넘기면 updater로 실행되므로 한 번 감싸서 저장
  const openTitleInput = (onSubmit: (title: string) => void) => setTitleSubmit(() => onSubmit);

  const set = (key: string, value: Value) => setData((prev) => ({ ...prev, [key]: value }));

  // 탭을 "선택"했을 때만 내용이 바뀜. 탭 바를 좌우로 밀어도 선택은 그대로(그냥 스크롤).
  // 선택한 탭이 가운데 오도록 탭 바만 이동 (양 끝은 넘어가지 않게 clamp)
  const selectTab = (index: number) => {
    setActiveIndex(index);
    const maxX = TABS.length * TAB_ITEM_WIDTH + TAB_BAR_PADDING * 2 - CARD_WIDTH;
    const x = index * TAB_ITEM_WIDTH + TAB_ITEM_WIDTH / 2 - CARD_WIDTH / 2;
    tabRef.current?.scrollTo({ x: Math.min(Math.max(x, 0), maxX), animated: true });
  };

  const handleComplete = () => {
    onComplete?.(data, date);
    onClose?.();
  };

  return (
    <View style={styles.root}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
            <Path d="M1 1l16 16M17 1L1 17" stroke={colors.black} strokeWidth={1.6} strokeLinecap="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={styles.title} pointerEvents="none">오늘의 트래킹</Text>
        <View style={styles.dateWrap} pointerEvents="box-none">
          <TouchableOpacity
            onPress={() => setCalendarOpen(true)}
            activeOpacity={0.6}
            hitSlop={{ top: 6, bottom: 6, left: 12, right: 12 }}
          >
            <Text style={styles.date}>{formatKoreanDate(date)}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.completeButton} onPress={handleComplete} activeOpacity={0.8}>
          <Text style={styles.completeText}>완료</Text>
        </TouchableOpacity>
      </View>

      {/* 탭: 좌우로 자유롭게 스크롤, 눌러서 선택 */}
      <View style={styles.tabBar}>
        <ScrollView
          ref={tabRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabContent}
        >
          {TABS.map((t, i) => (
            <TouchableOpacity
              key={t.key}
              style={styles.tabItem}
              activeOpacity={0.7}
              onPress={() => selectTab(i)}
            >
              <Text style={[styles.tabLabel, i === activeIndex && styles.tabLabelActive]}>
                {t.label}
              </Text>
              {i === activeIndex && <View style={styles.tabUnderline} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* 선택된 탭의 내용만 표시(위아래 스크롤). 나머지는 숨겨서 입력값/상태 유지 */}
      {TABS.map((t, i) => {
        const Page = PAGES[t.key];
        return (
          <ScrollView
            key={t.key}
            style={[styles.page, i !== activeIndex && styles.pageHidden]}
            contentContainerStyle={styles.pageContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            // 내용이 영역보다 짧아도(가계부 접힌 상태) 스크롤 제스처가 시작되도록 함.
            // 없으면 펼친 직후 늘어난 높이가 반영되기 전까지 iOS가 드래그를 스크롤로 인식하지 않음
            alwaysBounceVertical
          >
            <BookTitleInputContext.Provider value={openTitleInput}>
              <Page data={data} set={set} />
            </BookTitleInputContext.Provider>
          </ScrollView>
        );
      })}

      {titleSubmit && (
        <BookTitleBar onSubmit={titleSubmit} onCancel={() => setTitleSubmit(null)} />
      )}

      {calendarOpen && (
        <CalendarPopup
          value={date}
          onSelect={(d) => {
            setDate(d);
            setCalendarOpen(false);
          }}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    backgroundColor: colors.bg,
    borderRadius: 30,
    overflow: 'hidden',
  },

  /* 날짜 선택 달력 */
  calendarDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
    zIndex: 10,
  },
  calendarPos: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 17,
  },

  /* 헤더 */
  header: {
    height: HEADER_HEIGHT,
    backgroundColor: colors.white,
  },
  closeButton: {
    position: 'absolute',
    left: 21,
    top: 28,
    zIndex: 1,
  },
  title: {
    position: 'absolute',
    top: 22,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.inter,
    fontSize: 24,
    lineHeight: 29,
    color: colors.black,
  },
  dateWrap: {
    position: 'absolute',
    top: 54,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  date: {
    textAlign: 'center',
    fontFamily: fonts.inter,
    fontSize: 14,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: colors.black,
  },
  completeButton: {
    position: 'absolute',
    right: 15,
    top: 20,
    width: 63,
    height: 30,
    borderRadius: 50,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeText: {
    fontFamily: fonts.inter,
    fontSize: 14,
    color: colors.black,
  },

  /* 탭 */
  tabBar: {
    height: TAB_HEIGHT,
    backgroundColor: colors.white,
  },
  tabContent: {
    paddingHorizontal: TAB_BAR_PADDING,
  },
  tabItem: {
    width: TAB_ITEM_WIDTH,
    alignItems: 'center',
    paddingTop: 6,
  },
  tabLabel: {
    fontFamily: fonts.inter,
    fontSize: 14,
    color: colors.black,
  },
  tabLabelActive: {
    fontWeight: '600',
    color: colors.accent,
  },
  tabUnderline: {
    marginTop: 12,
    width: 86,
    height: 2,
    backgroundColor: colors.accent,
  },

  /* 페이지 */
  page: {
    width: CARD_WIDTH,
    height: PAGE_HEIGHT,
  },
  pageHidden: {
    display: 'none',
  },
  pageContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 12,
  },

  /* 카드 / 행 */
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    paddingHorizontal: 18,
    overflow: 'visible',
  },
  row: {
    minHeight: 63,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
  },
  // 가계부 항목 행(현금, CMA / 입력하기 / 원 등)은 Figma에서 14px
  textCompact: {
    fontSize: 14,
    lineHeight: 17,
  },

  /* 슬라이더 */
  // 슬라이더 시작 x=108 = 카드 패딩 18 + 라벨 열 90
  sliderLabel: {
    width: 90,
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
  },
  sliderRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sliderTrack: {
    flex: 1,
    height: SLIDER_KNOB,
    justifyContent: 'center',
  },
  sliderFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: SLIDER_KNOB,
    borderRadius: SLIDER_KNOB / 2,
    backgroundColor: colors.accent,
  },
  sliderKnob: {
    position: 'absolute',
    top: (SLIDER_KNOB - 4) / 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.white,
  },
  sliderZone: {
    position: 'absolute',
    top: -12,
    bottom: -12,
  },
  sliderDot: {
    position: 'absolute',
    top: (SLIDER_KNOB - 4) / 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.placeholderBar2,
  },
  sliderValue: {
    width: 12,
    fontFamily: fonts.inter,
    fontSize: 16,
    color: colors.black,
    textAlign: 'right',
  },

  /* 숫자 입력 */
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  input: {
    minWidth: 60,
    padding: 0,
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
    textAlign: 'right',
  },
  inputTouch: {
    minWidth: 60,
    alignItems: 'flex-end',
  },
  inputPlaceholder: {
    color: 'rgba(0,0,0,0.6)',
  },
  inputFilled: {
    fontWeight: '700',
    color: colors.accent,
  },
  inputFilledLarge: {
    fontWeight: '600',
  },
  inputWrapLarge: {
    gap: 9,
  },
  rowLarge: {
    alignItems: 'flex-start',
    paddingVertical: 22,
  },
  unit: {
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
  },

  /* 라디오 / 칩 */
  chipGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
  },
  chip: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipLabel: {
    flexShrink: 1,
    fontFamily: fonts.inter,
    fontSize: 14,
    color: colors.black,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: RADIO_OFF,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    backgroundColor: colors.accent,
  },
  radioDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.white,
  },
  periodOptions: {
    flexDirection: 'row',
    paddingBottom: 16,
    paddingLeft: 86,
  },

  /* 디지털 집중 */
  goalLabel: {
    width: 90,
  },
  goalTag: {
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 22.4,
    fontWeight: '600',
    color: colors.accent,
  },
  goalText: {
    lineHeight: 22.4,
  },
  goalChoices: {
    flexDirection: 'row',
    gap: 24,
  },

  /* 북트래커 */
  bookTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 20,
  },
  bookTitle: {
    flex: 1,
    fontFamily: fonts.inter,
    fontSize: 16,
    fontWeight: '600',
    color: colors.black,
  },
  bookGenre: {
    marginLeft: 8,
    fontFamily: fonts.inter,
    fontSize: 16,
    fontWeight: '600',
    color: colors.black,
  },

  /* 날짜 선택 달력 (Figma node 87:1161) — 카드 기준 left 16 / top 54, 320 x 383 */
  calDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.25)', // Figma #00000040
  },
  calBox: {
    position: 'absolute',
    top: 54,
    left: 16,
    width: 320,
    paddingTop: 25,
    paddingBottom: 10, // 마지막 주 숫자 아래 여백 (상자 높이 383)
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  calClose: {
    position: 'absolute',
    left: 21,
    top: 28,
    zIndex: 1,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 20,
  },
  calArrow: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 에셋은 아래 방향 화살표 → 회전해서 좌/우로 사용 (Figma와 동일)
  calArrowLeft: {
    transform: [{ rotate: '90deg' }],
  },
  calArrowRight: {
    transform: [{ rotate: '-90deg' }],
  },
  calTitle: {
    fontFamily: fonts.inter,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.black,
  },
  calWeekRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginTop: 25, // 요일 행 top 74
  },
  calWeekday: {
    width: CAL_WEEKDAY_W,
    textAlign: 'center',
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
  },
  calDivider: {
    height: 1,
    marginTop: 12,
    marginHorizontal: 12,
    backgroundColor: colors.placeholderBar, // #D5D5D5
  },
  calGrid: {
    marginTop: 12, // 첫 주 칸 top 118 (원 129 / 숫자 134)
    marginLeft: CAL_GRID_LEFT,
  },
  calRow: {
    flexDirection: 'row',
  },
  calCell: {
    width: CAL_CELL_W,
    height: CAL_CELL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 기록 가능한 날(오늘 이전) 기본 원
  calCircle: {
    position: 'absolute',
    width: CAL_CIRCLE,
    height: CAL_CIRCLE,
    borderRadius: CAL_CIRCLE / 2,
    backgroundColor: RADIO_OFF, // #E0E0E0
  },
  calCircleSelected: {
    backgroundColor: colors.accent,
  },
  calDay: {
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '700',
    color: colors.white,
  },
  calDaySelected: {
    color: colors.black,
  },
  calDayFuture: {
    color: RADIO_OFF, // #E0E0E0
  },
  calBubble: {
    position: 'absolute',
    width: CAL_BUBBLE_W,
    height: CAL_BUBBLE_H,
  },
  // 말풍선 몸통(가로 4~53, 세로 0~30) 가운데
  calBubbleText: {
    position: 'absolute',
    left: 4,
    width: 49,
    top: 7,
    textAlign: 'center',
    fontFamily: fonts.inter,
    fontSize: 14,
    lineHeight: 17,
    color: colors.black,
  },

  /* 책 제목 입력 바 (Figma node 6:3287) — 탭 바 바로 아래(카드 top 136)에 353x70 */
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: DIM,
  },
  titleBar: {
    position: 'absolute',
    top: HEADER_HEIGHT + TAB_HEIGHT + 2,
    left: 0,
    width: CARD_WIDTH,
    height: 70,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 30,
    backgroundColor: colors.bg,
  },
  titleField: {
    width: 250,
    height: 30,
    borderRadius: 50,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  titleInput: {
    height: 30,
    paddingVertical: 0,
    paddingLeft: 16,
    paddingRight: 34, // 지우기 X(x=228, 12px) 자리
    fontFamily: fonts.inter,
    fontSize: 14,
    color: colors.black,
  },
  titleClear: {
    position: 'absolute',
    left: 228,
    top: 9,
  },
  titleCancel: {
    width: 63,
    height: 30,
    borderRadius: 50,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCancelText: {
    fontFamily: fonts.inter,
    fontSize: 14,
    color: colors.black,
  },
  addBook: {
    alignSelf: 'center',
    marginTop: 12,
  },

  sectionTitle: {
    fontFamily: fonts.inter,
    fontSize: 16,
    color: colors.black,
  },
  // 섹션 안 항목 행은 헤더보다 13px 안쪽으로 들여쓰기
  itemRow: {
    paddingHorizontal: 13,
  },

  /* 2열 라디오 카드: 사회활동 여가 (6:1025) · 환경 날씨 (6:2957) */
  leisureSnsCard: {
    paddingRight: 20,
  },
  leisureLabel: {
    fontFamily: fonts.inter,
    fontSize: 16,
    lineHeight: 19,
    color: colors.black,
    textAlign: 'center',
  },
  gridLabel: {
    width: 68,
  },
  // 환경 > 날씨 라벨은 왼쪽 정렬 (Figma node 6:2957, x=18)
  weatherLabel: {
    textAlign: 'left',
  },
  gridRow: {
    alignItems: 'flex-start',
    paddingTop: 22,
    paddingBottom: 22,
  },
  // 라디오 시작 x=108 (카드 패딩 18 + 라벨 68 + 22), 행 간격 37 (항목 높이 17 + 20)
  gridTwoCol: {
    marginLeft: 22,
    marginTop: 2,
    rowGap: 20,
  },
  // 왼쪽 열 137px (108 → 245)
  gridColLeft: {
    width: 137,
  },
  gridColRight: {
    width: undefined,
    flex: 1,
  },
  // 오른쪽 열(휴식/운동/기타)이 잘리지 않도록 오른쪽 여백만 줄임 (Figma에서 '기타' 끝 ≈ 카드 우측 -16)
  gridCard: {
    paddingRight: 12,
  },

});
