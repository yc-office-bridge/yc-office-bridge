// 팀 사무실 평면도 · 부서(방) · 데스크 데모 데이터
// - 팀(YT · KR)마다 방 8개 + 가운데 복도. 로그인한 팀의 방만 보여요.
// - 좌표(x, y, w, h)는 12칸 격자 단위. 맨 위에 대표실 · 회의실 · 라운지, 그 아래 부서가 4개씩 나란히.
// - 편집(끌기 · 크기 · 추가 · 삭제 · 연필)한 결과는 이 브라우저에 팀별로 저장돼요 (team-office.tsx).
// - 실제 연동이 생기면 이 파일 대신 서버 데이터로 바꾸면 돼요.

import type { AgentToolPlan, RegisteredPlugin } from "./agent-capabilities";
import type { AiChoice } from "./ai-plugins";



export type DeskStatus = "run" | "idle" | "approval" | "setup";
export const DESK_LABEL: Record<DeskStatus, string> = { run: "작업 중", idle: "대기", approval: "결재 대기", setup: "설정 전" };

export type FloorAgent = {
  id: string;
  name: string;
  color: string; // 범례 네모 · 캐릭터 옷 색
  deskColor?: string; // 지정하지 않으면 소속 부서 색
  look?: number; // 기존 캐릭터 번호 또는 저장한 자동 조합
  lead?: boolean;
  role: string;
  log: string; // 지금 하는 일 / 최근 기록
  status: DeskStatus;
  last: string;
  next: string;
  /** 직원 프로필: 한마디 · 기억(맥락) · 업무 매뉴얼 · 스킬 — 비어 있으면 역할에서 기본값을 만들어요 */
  line?: string;
  memory?: string;
  manual?: string;
  skills?: string[];
  plugins?: RegisteredPlugin[];
  taskTools?: AgentToolPlan;
  /** 이 직원이 쓰는 AI (없으면 자동 = Claude) */
  ai?: AiChoice;
};

export const ROOM_KINDS = ["desks", "meeting", "conference", "lounge", "shared"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];
export const ROOM_ICON_GROUPS = {
  "사무실 · 공용": {
    crown: "대표실", people: "회의", sofa: "라운지", grid: "공용 공간", monitor: "데스크",
    door: "출입구", key: "열쇠", building: "건물",
  },
  "콘텐츠 · 디자인": {
    megaphone: "마케팅", film: "영상", camera: "촬영", image: "디자인", scissors: "편집",
    headphones: "오디오", microphone: "녹음", pen: "글쓰기",
  },
  "기획 · 업무": {
    clipboard: "기획", calendar: "일정", checklist: "검수", target: "목표", lightbulb: "아이디어",
    clock: "시간", flag: "이정표", route: "업무 흐름",
  },
  "고객 · 소통": {
    headset: "고객 응대", chat: "대화", mail: "이메일", phone: "전화", handshake: "협업",
    heart: "고객 관리", user: "직원", globe: "글로벌",
  },
  "자료 · 분석": {
    folder: "자료", chart: "추세", database: "데이터", search: "리서치", archive: "보관",
    file: "문서", bars: "성과", pie: "비율",
  },
  "기술 · 운영": {
    chip: "AI 운영", code: "개발", settings: "설정", shield: "보안", cloud: "클라우드",
    link: "연결", server: "서버", automation: "자동화",
  },
  "부동산 · 현장": {
    house: "부동산", mapPin: "위치", map: "지도", briefcase: "업무 가방", construction: "현장",
    ruler: "측정", car: "이동", signpost: "안내",
  },
} as const;
export type RoomIconGroup = keyof typeof ROOM_ICON_GROUPS;
export type RoomIconName = {
  [Group in RoomIconGroup]: keyof (typeof ROOM_ICON_GROUPS)[Group]
}[RoomIconGroup];

const roomIconNames = new Set(Object.values(ROOM_ICON_GROUPS).flatMap(group => Object.keys(group)));

export function isRoomIcon(value: unknown): value is RoomIconName {
  return typeof value === "string" && roomIconNames.has(value);
}

export type Room = {
  hidden?: boolean;
  id: string;
  name: string;
  sub: string;
  floor: string; // 바닥색 (버튼 네모도 같은 색)
  kind: RoomKind;
  icon?: RoomIconName;
  x: number;
  y: number;
  w: number;
  h: number;
  desc: string;
  agents: FloorAgent[];
  approvals?: number; // 결재 기다리는 건수 (빨간 테두리 + 숫자)
  tag?: { text: string; tone: "red" | "dark" | "purple" };
  /** 부서 관리: 작업 단계(같은 번호 = 동시에 일함) · 최종 검수(늘 맨 뒤) */
  stage?: number;
  final?: boolean;
  /** 팀방: 팀 기억 · 맥락, 업무 규칙 */
  memory?: string[];
  rules?: string;
};

const at = (x: number, y: number, w = 3, h = 6) => ({ x, y, w, h });
const ag = (id: string, name: string, color: string, role: string, log: string, status: DeskStatus, last: string, next: string, lead = false): FloorAgent => ({ id, name, color, role, log, status, last, next, lead });

const YT: Room[] = [
  { id: "boss", name: "대표실", sub: "결재", floor: "#f7c6d4", kind: "meeting", ...at(0, 0, 3, 6), approvals: 3, desc: "팀장이 사람의 결정이 필요한 업무를 올리는 곳.", agents: [] },
  { id: "conf", name: "회의실", sub: "팀 회의", floor: "#c9b7e6", kind: "conference", ...at(3, 0, 6, 6), desc: "여러 방이 함께 정하는 회의. 지금 예약된 회의는 없어요.", agents: [] },
  { id: "lounge", name: "라운지", sub: "대기 중인 에이전트", floor: "#a8e0cf", kind: "lounge", ...at(9, 0, 3, 6), desc: "지금 할 일이 없는 에이전트가 쉬는 곳. 다음 업무가 오면 자기 책상으로 가요.", agents: [] },
  {
    id: "shorts", name: "쇼츠 편집실", sub: "쇼츠 · 릴스 편집", floor: "#e9a3a3", kind: "desks", ...at(0, 6), approvals: 1, tag: { text: "ON AIR", tone: "red" },
    desc: "쇼츠 · 릴스 편집, 자막 얹기, 업로드 직전 확인. 매일 10:00 편집 시작.",
    agents: [
      ag("yt-sl", "쇼츠 리드", "#a16207", "팀장: 편집본 검수, 제목 · 태그 · 섬네일 결정", "급습 인터뷰 쇼츠 #12 — 섬네일 A/B 결재 올림", "approval", "11월 30일 11:05", "12월 1일 10:00", true),
      ag("yt-ed", "편집", "#f6c344", "컷 편집 · 자막 타이밍", "쇼츠 #13 러프컷 2/3 진행 중", "run", "11월 30일 15:40", "진행 중"),
      ag("yt-cl", "클리퍼", "#0ea5e9", "롱폼에서 30초 하이라이트 자르기", "새 롱폼 없음 · 다음 업로드 기다림", "idle", "11월 29일 18:10", "12월 1일 10:00"),
    ],
  },
  {
    id: "long", name: "롱폼 편집실", sub: "인터뷰 · 매물 투어", floor: "#a99be0", kind: "desks", ...at(3, 6),
    desc: "인터뷰 · 매물 투어 롱폼 편집. 쇼츠 편집실에 하이라이트 구간을 넘겨줘요.",
    agents: [
      ag("yt-ll", "롱폼 에디터", "#16a34a", "팀장: 롱폼 구성 · 최종 컷 확인", "분양 프로젝트 투어 2편 구성안 작성", "run", "11월 30일 14:20", "진행 중", true),
      ag("yt-co", "컬러 담당", "#7c3aed", "색 보정 · 오디오 정리", "2편 촬영본 받기 전 · 대기", "idle", "11월 28일 17:02", "12월 2일 09:00"),
    ],
  },
  {
    id: "subs", name: "자막 · 섬네일", sub: "KR 캔버스 연동", floor: "#9fc0dc", kind: "desks", ...at(6, 6), tag: { text: "KR 캔버스 연동", tone: "purple" },
    desc: "자막 파일 · 섬네일 문구. 섬네일 그림은 캔버스에서 KR 디자인팀과 주고받아요.",
    agents: [
      ag("yt-sub", "자막 AI", "#ec4899", "자막 파일 · 오탈자 확인", "쇼츠 #13 자막 초안 대기 (러프컷 기다림)", "idle", "11월 30일 11:00", "편집 끝나면"),
      ag("yt-th", "섬네일 문구", "#f97316", "섬네일 문구 3안 작성", "쇼츠 #12 문구 확정 — KR v2 반영", "run", "11월 30일 13:12", "진행 중"),
    ],
  },
  {
    id: "upload", name: "업로드 · 예약 게시", sub: "YouTube 예약", floor: "#8fc3b4", kind: "desks", ...at(9, 6), approvals: 1, tag: { text: "YOUTUBE", tone: "dark" },
    desc: "승인된 영상만 예약 게시해요. 승인 없이는 아무것도 나가지 않아요.",
    agents: [
      ag("yt-up", "업로드 담당", "#0f766e", "팀장: 예약 게시 · 게시 후 확인", "쇼츠 #12 승인 기다림 · 금 11:00 예약 자리 잡아둠", "approval", "11월 30일 10:30", "12월 4일 11:00", true),
      ag("yt-seo", "SEO", "#3b82f6", "제목 · 설명 · 태그 최적화", "태그 12개 → 8개로 정리 완료", "idle", "11월 30일 10:45", "12월 1일 10:00"),
      ag("yt-an", "분석가", "#6366f1", "주간 조회 · 시청 지속 리포트", "YouTube 연결 전 · 아직 가동 전", "setup", "—", "연결 후"),
    ],
  },
  {
    id: "broll", name: "B-roll 자료실", sub: "Drive", floor: "#d9a97a", kind: "desks", ...at(0, 12), approvals: 1, tag: { text: "막힘 · 저장 권한", tone: "red" },
    desc: "촬영 원본 · B-roll 정리, Drive '편집 초안'에 저장. 지금은 쓰기 권한이 꺼져 있어요.",
    agents: [
      ag("yt-sc", "스카우트", "#78350f", "팀장: B-roll 고르기 · 목록 작성", "분양 프로젝트 B-roll 목록 v2 — 저장 권한 결재 올림", "approval", "11월 30일 13:40", "권한 해결 후", true),
      ag("yt-br", "B-roll 정리", "#1d4ed8", "파일명 규칙 · 폴더 정리", "Drive 저장 막힘 — '편집 초안' 쓰기 OFF", "idle", "11월 30일 13:41", "권한 해결 후"),
    ],
  },
  {
    id: "plan", name: "기획 · 리서치", sub: "주간 일정", floor: "#e8c9a0", kind: "desks", ...at(3, 12),
    desc: "주간 쇼츠 일정 · 주제 리서치. Notion '쇼츠 업무'에 날짜를 넣어요.",
    agents: [ag("yt-pl", "기획 AI", "#0891b2", "주간 일정 · 주제 고르기", "다음 주 쇼츠 5개 주제 후보 정리", "run", "11월 30일 12:00", "12월 7일 09:00")],
  },
];

const KR: Room[] = [
  { id: "boss", name: "대표실", sub: "결재", floor: "#f7c6d4", kind: "meeting", ...at(0, 0, 3, 6), approvals: 3, desc: "팀장이 사람의 결정이 필요한 업무를 올리는 곳.", agents: [] },
  { id: "conf", name: "회의실", sub: "팀 회의", floor: "#c9b7e6", kind: "conference", ...at(3, 0, 6, 6), desc: "여러 방이 함께 정하는 회의. 지금 예약된 회의는 없어요.", agents: [] },
  { id: "lounge", name: "라운지", sub: "대기 중인 에이전트", floor: "#a8e0cf", kind: "lounge", ...at(9, 0, 3, 6), desc: "지금 할 일이 없는 에이전트가 쉬는 곳. 다음 업무가 오면 자기 책상으로 가요.", agents: [] },
  {
    id: "thumb", name: "섬네일 스튜디오", sub: "YT 캔버스 연동", floor: "#9fc0dc", kind: "desks", ...at(0, 6), approvals: 1, tag: { text: "YT 캔버스 연동", tone: "purple" },
    desc: "유튜브 섬네일 시안. YT 요청은 캔버스로 들어와 이 방 할 일에 자동 등록돼요.",
    agents: [
      ag("kr-tl", "그래픽 디자이너", "#2563eb", "팀장: 섬네일 시안 · 최종 파일", "쇼츠 #12 섬네일 v2 두 안 결재 올림", "approval", "11월 30일 12:30", "12월 1일 10:00", true),
      ag("kr-ret", "리터처", "#f59e0b", "사진 보정 · 누끼", "매물 외관 사진 4장 보정 중", "run", "11월 30일 15:10", "진행 중"),
    ],
  },
  {
    id: "card", name: "카드뉴스 · 캐러셀", sub: "인스타", floor: "#a99be0", kind: "desks", ...at(3, 6), approvals: 1,
    desc: "인스타 카드뉴스 · 캐러셀 디자인. 문구는 카피 AI가, 그림은 이 방이 맡아요.",
    agents: [
      ag("kr-cl", "캐러셀 리드", "#7c3aed", "팀장: 캐러셀 구성 · 장수 결정", "임대 가이드 7장 캐러셀 구성안 결재 올림", "approval", "11월 30일 14:00", "진행 중", true),
      ag("kr-cp", "카피 AI", "#db2777", "장마다 문구 작성", "문구 7장 중 5장 완료", "run", "11월 30일 14:30", "진행 중"),
    ],
  },
  {
    id: "brand", name: "브랜드 검수", sub: "가이드 · 색 · 로고", floor: "#e8c9a0", kind: "desks", ...at(6, 6),
    desc: "REMAX 브랜드 가이드(색 · 로고 · 글꼴) 맞는지 마지막 확인.",
    agents: [ag("kr-qa", "브랜드 검수", "#0369a1", "팀장: 가이드 위반 찾기", "이번 주 검수할 시안 없음", "idle", "11월 29일 16:00", "시안 오면", true)],
  },
  {
    id: "print", name: "인쇄 · 매물 전단", sub: "PDF", floor: "#8fc3b4", kind: "desks", ...at(9, 6), approvals: 1, tag: { text: "PRINT", tone: "dark" },
    desc: "오픈하우스 전단 · 매물 시트 PDF. 인쇄소 전달 전 결재가 꼭 필요해요.",
    agents: [
      ag("kr-pr", "전단 디자이너", "#0d9488", "팀장: 전단 · 매물 시트", "87 Peter 오픈하우스 전단 결재 올림", "approval", "11월 30일 11:40", "12월 2일 09:00", true),
      ag("kr-lay", "레이아웃", "#64748b", "인쇄 여백 · 해상도 확인", "인쇄소 연결 전 · 아직 가동 전", "setup", "—", "연결 후"),
    ],
  },
  {
    id: "assets", name: "자료실", sub: "Dropbox", floor: "#d9a97a", kind: "desks", ...at(0, 12),
    desc: "로고 · 사진 · 폰트 원본. Dropbox에서 읽기만 해요.",
    agents: [ag("kr-as", "자료 정리", "#92400e", "원본 파일 찾기 · 이름 정리", "새 매물 사진 12장 폴더 정리", "run", "11월 30일 15:00", "진행 중")],
  },
  {
    id: "brief", name: "브리프 · 리서치", sub: "레퍼런스", floor: "#e9a3a3", kind: "desks", ...at(3, 12),
    desc: "요청 브리프 정리 · 레퍼런스 모으기.",
    agents: [ag("kr-br", "브리퍼", "#16a34a", "브리프 요약 · 레퍼런스", "새 요청 없음", "idle", "11월 30일 09:30", "요청 오면")],
  },
];

const HQ: Room[] = [
  { id: "boss", name: "대표실", sub: "최종 결재", floor: "#f7c6d4", kind: "meeting", ...at(0, 0, 3, 6), approvals: 3, desc: "팀장이 사람의 결정이 필요한 업무를 올리는 곳.", agents: [] },
  { id: "conf", name: "회의실", sub: "팀장 회의", floor: "#c9b7e6", kind: "conference", ...at(3, 0, 6, 6), desc: "팀장들이 모여 이번 주 우선순위를 정하는 곳. 지금 예약된 회의는 없어요.", agents: [] },
  { id: "lounge", name: "라운지", sub: "대기 중인 에이전트", floor: "#a8e0cf", kind: "lounge", ...at(9, 0, 3, 6), desc: "지금 할 일이 없는 에이전트가 쉬는 곳.", agents: [] },
  {
    id: "chief", name: "AI 총괄 실장실", sub: "업무 배정 · 보고", floor: "#e8c9a0", kind: "desks", ...at(0, 6), approvals: 1,
    desc: "요청을 받아 업무를 나누고 각 팀에 배정해요. 진행과 결과를 대표에게 보고해요.",
    agents: [
      ag("hq-chief", "AI 총괄 실장", "#c8312a", "팀장: 업무 분석 · 배정 · 보고", "이번 주 업무 10건 배정 · 결재 3건 정리", "approval", "11월 30일 16:00", "12월 1일 09:00", true),
      ag("hq-ops", "운영 관리 AI", "#64748b", "일정 · 업무 · 회의 기록", "주간 회의록 정리 예약", "run", "11월 30일 15:30", "진행 중"),
    ],
  },
  {
    id: "yt", name: "YT 유튜브 팀", sub: "유튜브 · 쇼츠 · 릴스", floor: "#e9a3a3", kind: "desks", ...at(3, 6), approvals: 1,
    desc: "유튜브 팀 AI가 쇼츠 · 롱폼을 만들어요. 자세한 방은 YT 탭에서 봐요.",
    agents: [ag("hq-yt", "유투브 팀 AI", "#a16207", "팀장: 유튜브 · 쇼츠 · 릴스", "쇼츠 #12 섬네일 결재 올림", "approval", "11월 30일 11:05", "12월 1일 10:00", true)],
  },
  {
    id: "kr", name: "KR 디자인팀", sub: "섬네일 · 캐러셀 · 전단", floor: "#9fc0dc", kind: "desks", ...at(6, 6), approvals: 1,
    desc: "디자인 AI가 섬네일 · 캐러셀 · 전단을 만들어요. 자세한 방은 KR 탭에서 봐요.",
    agents: [ag("hq-kr", "디자인 AI", "#2563eb", "팀장: 광고 이미지 · 브랜드 가이드", "임대 가이드 캐러셀 결재 올림", "approval", "11월 30일 14:00", "진행 중", true)],
  },
  {
    id: "content", name: "기획 · 카피 · 마케팅", sub: "전략 · 문구 · SNS", floor: "#a99be0", kind: "desks", ...at(9, 6),
    desc: "콘텐츠 일정 기획, 한/영 문구, SNS · 뉴스레터.",
    agents: [
      ag("hq-plan", "기획 AI", "#0891b2", "팀장: 콘텐츠 전략 · 일정", "주간 쇼츠 일정안 예약", "run", "11월 30일 13:00", "12월 1일 09:00", true),
      ag("hq-copy", "카피라이터 AI", "#db2777", "한국어 · 영어 문구", "쇼츠 제목 · 섬네일 문구 3안 검수 중", "run", "11월 30일 14:30", "진행 중"),
      ag("hq-mkt", "마케팅 AI", "#16a34a", "SNS · 광고 · 뉴스레터", "12월 뉴스레터 초안", "run", "11월 30일 12:00", "진행 중"),
    ],
  },
  {
    id: "market", name: "시장 조사 · 분양", sub: "동향 · 프로젝트 자료", floor: "#d9a97a", kind: "desks", ...at(0, 12), tag: { text: "막힘", tone: "dark" },
    desc: "부동산 동향 · 경쟁 분석, 분양 프로젝트 자료 정리.",
    agents: [
      ag("hq-market", "시장 조사 AI", "#78350f", "팀장: 동향 조사 · 자료 정리", "이번 주 콘도 시세 요약", "run", "11월 30일 10:00", "진행 중", true),
      ag("hq-sales", "분양 담당 AI", "#1d4ed8", "프로젝트 자료 · 분양 정보", "분양 자료 정리 — 원본 대기", "idle", "11월 29일 17:00", "원본 오면"),
    ],
  },
  {
    id: "check", name: "검수 · 고객 문의", sub: "규정 · 품질 · 답변", floor: "#8fc3b4", kind: "desks", ...at(3, 12), approvals: 1, final: true,
    desc: "올라가기 전 마지막 확인(규정 · 품질), 고객 문의 답변 초안.",
    agents: [
      ag("hq-review", "검수 AI", "#0369a1", "팀장: 내용 · 규정 · 품질 확인", "카피 3안 규정 확인 중", "run", "11월 30일 15:00", "진행 중", true),
      ag("hq-cs", "고객 문의 AI", "#f97316", "상담 정리 · 답변 초안", "문의 답변 초안 2건 결재 올림", "approval", "11월 30일 11:20", "12월 1일 10:00"),
    ],
  },
];

export const TEAM_FLOOR: Record<"hq"|"yt"|"kr", Room[]> = { yt: YT, kr: KR, hq: HQ };

// 라운지: 지금 대기 중인 에이전트 모두
export function idleOf(rooms: Room[]) {
  return rooms.flatMap((r) => r.agents.filter((a) => a.status === "idle").map((a) => ({ room: r, agent: a })));
}

export function loungeRoom(rooms: Room[]) {
  return rooms.find(room => room.kind === "lounge" && !room.hidden);
}

export function restLocation(rooms: Room[]) {
  return loungeRoom(rooms) ? "라운지에서" : "자기 데스크에서";
}

export function roomStatus(r: Room, rooms: Room[]): DeskStatus {
  if (r.kind === "meeting") return (r.approvals ?? 0) > 0 ? "approval" : "idle";
  if (r.kind === "lounge") return idleOf(rooms).length ? "idle" : "run";
  if (r.kind === "conference" || r.kind === "shared") return "idle";
  if ((r.approvals ?? 0) > 0 || r.agents.some((a) => a.status === "approval")) return "approval";
  if (r.agents.some((a) => a.status === "run")) return "run";
  if (r.agents.length && r.agents.every((a) => a.status === "setup")) return "setup";
  return "idle";
}

// 새 부서 · 바닥색 고르기
export const FLOOR_COLORS = ["#ff1200", "#0043ff", "#660000", "#000e35", "#f7f5ee", "#000000"];
export const AGENT_COLORS = FLOOR_COLORS;

// Unstaffed live-office template for a newly founded team.
export function newOfficeFloor(): Room[] {
  return [
    ...YT.slice(0,3).map(({id,name,kind,x,y,w,h,floor})=>({id,name,kind,x,y,w,h,floor,sub:"",desc:"",agents:[]})),
    {id:"work",name:"업무실",kind:"desks",...at(0,6,6,6),floor:"#f7f5ee",sub:"팀 업무",desc:"",agents:[]}
  ];
}
