// 공연일 주차 예보 — 기획서(Word) 생성 스크립트
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Footer,
  AlignmentType, WidthType, ShadingType, BorderStyle, VerticalAlign, LevelFormat,
  LineRuleType, PageNumber, TableLayoutType, PageBreak, HeightRule,
} = require("docx");

const FONT = { ascii: "Malgun Gothic", hAnsi: "Malgun Gothic", eastAsia: "맑은 고딕", cs: "Malgun Gothic" };
const W = 9638;               // 본문 폭(DXA): A4 11906 - 좌우 20mm
const NAVY = "1C3D62", GRAY = "E5E5E5", THEAD = "DFE6F7";
const BODY = 22, SMALL = 19, CAP = 18;          // half-points: 11pt, 9.5pt, 9pt
const LINE_BODY = 330, LINE_SMALL = 270;        // 고정(exact) 줄 높이(twips): Word·한글·LibreOffice에서 같은 높이로 나오게
const FIG = (process.env.PF_FIG || "/home/claude/plan/fig") + "/";

// ---------- inline markup: **굵게**, 【자리표시】(노란 강조) ----------
function runs(text, o = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|【[^】]*】)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...o }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), ...o, bold: true }));
    else out.push(new TextRun({ text: t, ...o, highlight: "yellow" }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...o }));
  return out;
}
const sp = (after = 60, before = 0, line = LINE_BODY) => ({ before, after, line, lineRule: LineRuleType.EXACT });
function P(text, o = {}) {
  return new Paragraph({
    alignment: o.align || AlignmentType.BOTH,
    spacing: sp(o.after ?? 60, o.before ?? 0, o.line ?? LINE_BODY),
    indent: o.indent, keepNext: o.keepNext, keepLines: true,
    children: runs(text, { size: o.size || BODY, color: o.color }),
  });
}
const B0 = (t, o = {}) => new Paragraph({ numbering: { reference: "bul", level: 0 }, alignment: o.align || AlignmentType.BOTH, spacing: sp(o.after ?? 50, o.before ?? 0), keepNext: o.keepNext, keepLines: true, children: runs(t, { size: BODY }) });
const B1 = (t, o = {}) => new Paragraph({ numbering: { reference: "bul", level: 1 }, alignment: AlignmentType.BOTH, spacing: sp(o.after ?? 40, 0), keepNext: o.keepNext, keepLines: true, children: runs(t, { size: BODY }) });
const gap = (h = 80) => new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, line: h, lineRule: LineRuleType.EXACT }, children: [new TextRun({ text: "", size: 4 })] });

const line = (c = "000000", s = 4) => ({ style: BorderStyle.SINGLE, size: s, color: c });
const NOB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
function bar(text, fill, color) {
  const bd = { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 3 };
  const bs = { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 5 };
  return new Paragraph({
    keepNext: true, keepLines: true,
    shading: { type: ShadingType.CLEAR, fill, color: "auto" },
    border: { top: bd, bottom: bd, left: bs, right: bs },
    indent: { left: 110, right: 110 },
    spacing: { before: 0, after: 0, line: LINE_BODY, lineRule: LineRuleType.EXACT },
    children: [new TextRun({ text, bold: true, size: BODY, color })],
  });
}
const SEC = (t) => [gap(140), bar(t, NAVY, "FFFFFF"), gap(90)];
const SUB = (t) => [gap(60), bar(t, GRAY, "000000"), gap(90)];

// ---------- 표 ----------
function cellParas(v, o) {
  const items = Array.isArray(v) ? v : [v];
  return items.map((t) => new Paragraph({
    alignment: o.align || AlignmentType.LEFT, keepNext: o.keepNext, keepLines: true,
    spacing: { before: 0, after: 0, line: LINE_SMALL, lineRule: LineRuleType.EXACT },
    children: runs(String(t), { size: o.size || SMALL, bold: o.bold }),
  }));
}
function T(widths, header, rows, o = {}) {
  const sum = widths.reduce((a, b) => a + b, 0);
  if (sum !== W) throw new Error("table width " + sum);
  const b = line("8C96A3", 4);
  const borders = { top: b, bottom: b, left: b, right: b };
  const together = o.keepTogether ?? (rows.length <= 3);   // 4행 이상 표는 쪽을 넘겨 나눌 수 있게(머리글 반복)
  const mk = (cells, isHead, ri) => {
    const kids = [];
    cells.forEach((v, ci) => {
      if (v === null) return;
      const obj = (v && typeof v === "object" && !Array.isArray(v)) ? v : { t: v };
      kids.push(new TableCell({
        width: { size: widths[ci], type: WidthType.DXA }, rowSpan: obj.rowSpan,
        shading: isHead ? { fill: THEAD, type: ShadingType.CLEAR, color: "auto" }
          : (o.firstColFill && ci === 0 ? { fill: "F3F5F8", type: ShadingType.CLEAR, color: "auto" } : undefined),
        margins: { top: 45, bottom: 45, left: 90, right: 90 },
        verticalAlign: VerticalAlign.CENTER, borders,
        children: cellParas(obj.t, {
          bold: isHead || (o.firstColBold && ci === 0),
          align: isHead ? AlignmentType.CENTER : (o.align && o.align[ci]) || AlignmentType.LEFT,
          keepNext: isHead || (together ? ri < rows.length - 1 : ri < 1),
        }),
      }));
    });
    return new TableRow({ cantSplit: true, tableHeader: isHead, children: kids });
  };
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED,
    rows: [mk(header, true, -1), ...rows.map((r, i) => mk(r, false, i))],
  });
}
function note(t) { return P(t, { size: CAP, color: "444444", after: 40, line: 260, before: 40 }); }

// ---------- 그림 ----------
function FIGURE(file, wpx, ratio, caption) {
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80, after: 30 },
      children: [new ImageRun({ type: "png", data: fs.readFileSync(FIG + file), transformation: { width: wpx, height: Math.round(wpx * ratio) },
        altText: { title: caption.slice(0, 40), description: caption, name: file } })] }),
    new Paragraph({ alignment: AlignmentType.LEFT, keepLines: true, spacing: { before: 0, after: 120, line: 260, lineRule: LineRuleType.EXACT },
      children: runs(caption, { size: CAP, color: "333333" }) }),
  ];
}

// =====================================================================
// 1쪽: 기획 요약서
// =====================================================================
const topHeader = new Table({
  width: { size: W, type: WidthType.DXA }, columnWidths: [2600, 2438, 4600], layout: TableLayoutType.FIXED,
  rows: [new TableRow({ height: { value: 900, rule: HeightRule.ATLEAST }, children: [
    new TableCell({ width: { size: 2600, type: WidthType.DXA }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, verticalAlign: VerticalAlign.CENTER,
      borders: { top: line(), bottom: line(), left: line(), right: line() },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "붙임 1", bold: true, size: 28, color: "FFFFFF" })] })] }),
    new TableCell({ width: { size: 2438, type: WidthType.DXA }, borders: { top: NOB, bottom: NOB, left: line(), right: line() }, children: [new Paragraph("")] }),
    new TableCell({ width: { size: 4600, type: WidthType.DXA }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, verticalAlign: VerticalAlign.CENTER,
      borders: { top: line(), bottom: line(), left: line(), right: line() },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "2026년도 공공데이터 활용 경진대회", bold: true, size: 26, color: "FFFFFF" })] })] }),
  ] })],
});

const H1 = (t) => new Paragraph({ spacing: sp(100, 200, 400), keepNext: true, children: [new TextRun({ text: t, bold: true, size: 28 })] });
const ITEM = (t) => new Paragraph({ spacing: sp(40, 110), keepNext: true, children: [new TextRun({ text: t, bold: true, size: BODY })] });

const summaryBox = new Table({
  width: { size: W, type: WidthType.DXA }, columnWidths: [W], layout: TableLayoutType.FIXED,
  rows: [new TableRow({ children: [new TableCell({
    width: { size: W, type: WidthType.DXA }, margins: { top: 60, bottom: 100, left: 170, right: 170 },
    borders: { top: line(), bottom: line(), left: line(), right: line() },
    children: [
      ITEM("1. 활용사례명"),
      P("**공연일 주차 예보** — 올림픽공원 공연 날 주차장이 언제 차고 빠지는지 10분 단위로 알려 줌", { after: 10 }),
      P("서비스 주소: https://concert-parking-forecast.isohex.workers.dev/", { size: SMALL, after: 30, align: AlignmentType.LEFT }),
      ITEM("2. 사용한 공공데이터명"),
      B0("**(한국체육산업개발 공공데이터)** 올림픽공원 주차장 입출차정보(전체구역), 차량·공연·날씨 연계 데이터, 실시간 주차현황"),
      B0("**(한국체육산업개발 누리집)** 주차장 예상 이용률 서비스, 올림픽공원 안내도·주차·일정 안내"),
      B0("**(타 기관·기타)** KOPIS 공연시설별 통계·공연상세(예술경영지원센터), OpenStreetMap"),
      ITEM("3. 요약"),
      B0("**문제:** 공연 날 본 주차장(동2·남2·북2문)은 공연 2~3시간 전부터 차고, 끝나면 한꺼번에 빠짐. 기관 ‘예상 이용률 서비스’는 주말 공연 시간대 혼잡도를 30분 간격으로 알려 주며, 평일 공연과 공연 뒤 퇴장은 아직 다루지 않음"),
      B0("**방법:** 2025년 입출차 기록(241만 건 중 135만 건 사용)으로 10분 단위 주차대수를 복원하고, 공연 차량 도착·퇴장 곡선을 뽑아 KOPIS 판매 수로 공연별 차량 수를 정해 예보"),
      B0("**결과:** 시간대별 예상 주차대수(80% 범위)와 실시간 값, 나가기 좋은 시각, 문별(동2·남2·북2) 퇴장 비중과 빠지는 시간, 다른 주차장 4곳의 걷는 시간을 지도와 함께 제공"),
      B0("**검증:** 11/27~29 조용필 공연 예보와 채점 기준을 미리 고정(해시 기록)하고, 기록보다 약 900대 높은 실시간 값을 두 방식으로 환산해 채점. 핵심 지표 11칸 중 9칸 맞음(퇴장 시작 차이 10~20분), 2칸은 환산에 따라 갈림, 틀림 0. 고친 12월 공연 8일 예보도 미리 고정"),
      new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 60, after: 0 },
        children: [new ImageRun({ type: "png", data: fs.readFileSync(FIG + "fig2_forecast.png"), transformation: { width: 580, height: Math.round(580 * 0.3939) },
          altText: { title: "11/27~29 예보 곡선", description: "11/27~29 조용필 공연 주말 시간대별 예상 주차대수와 80% 범위, 사흘 실제 값(환산 A 실선, 환산 B 점선)", name: "summary_forecast" } })] }),
      P("예보는 공연 전 도착 시간대에 실제보다 높았고, 공연·퇴장 시간대에는 차이가 줄어듦(실선 환산 A·점선 B, 그림 1)", { size: CAP, color: "444444", align: AlignmentType.CENTER, after: 20, line: 260 }),
      ITEM("4. 기대효과"),
      B0("**방문객:** 차를 가져갈지, 언제 도착·출발할지, 어느 문으로 나갈지 미리 결정"),
      B0("**기관:** 시간대·문별 주차 안내 인력 배치, ‘예상 이용률 서비스’ 보완(평일 공연·퇴장 안내)"),
      B0("**지역:** 공연 직후 몰리는 차량을 시간·문별로 나눠 주변 도로 혼잡 완화와 대중교통 유도"),
      B0("**데이터:** 실시간 값과 입출차 기록의 차이(출차 미기록 추정) 등 품질 개선점을 찾아 제안", { after: 20 }),
    ],
  })] })],
});

// =====================================================================
// 상세 기획서
// =====================================================================
const detail = [];
const add = (...xs) => xs.flat().forEach((x) => detail.push(x));

add(new Paragraph({ pageBreakBefore: true, spacing: sp(120, 0, 400), keepNext: true, children: [new TextRun({ text: "○ 상세 기획서(10장 이내)", bold: true, size: 28 })] }));

// ---- 1. 개요 ----
add(SEC("1. 활용사례 개요"), SUB("1-1. 활용사례 명"));
add(P("**공연일 주차 예보** — 올림픽공원 공연 날, 주차장이 언제 차고 언제 빠지는지 10분 단위로 알려 주는 서비스"));

add(SUB("1-2. 활용사례 기능, 특징 등 세부내용"));
add(B0("공연이 있는 날 올림픽공원 **본 주차장(동2·남2·북2문)**의 주차대수를 10분 단위로 예보하고, 언제 도착·출발하면 덜 붐비는지, 어느 출입문이 빨리 빠지는지 알려 주는 웹 서비스", { keepNext: true }));
add(gap(40));
add(T([1900, 5000, 2738], ["기능", "내용", "이용자가 얻는 답"], [
  ["시간대별 예보", "06시~다음 날 02시, 10분 단위 예상 주차대수와 80% 범위", "몇 시부터 붐비나"],
  ["나가기 좋은 시각", "퇴장 시작 시각, 퇴장 시작 30·60·90분 뒤 남는 차", "공연 끝나고 언제 출발하나"],
  ["문별 퇴장 안내", "동2·남2·북2문 퇴장 비중, 절반·90%가 빠지는 시간, 공연장별 가까운 주차 구역", "어느 문·구역이 빠른가"],
  ["공연 정보", "그날 공연장·시작 시각, KOPIS 판매 규모로 정한 공연 차량 수(예보에 더하지 않은 공연은 따로 표시)", "오늘 공연이 얼마나 큰가"],
  ["실시간 비교", "예보와 기관 실시간 주차대수를 같은 단위로 환산해 한 화면에 표시, 범위를 벗어나면 알림", "지금 예보가 맞고 있나"],
  ["다른 주차장", "서2·서1·남3·남4문 주차장의 공연장까지 걷는 시간, 2025년 공연일 기록(공연 중 차 수, 공연 뒤 나간 차)", "본 주차장 말고 어디에"],
  ["검증 기록", "공연 묶음마다 예보를 미리 고정하고, 끝난 뒤 지표별 판정과 판정 수, 80% 범위 적중률 공개(11/27~29, 12월 3묶음)", "믿을 만한가"],
], { firstColBold: true, firstColFill: true }));
add(FIGURE("fig2_forecast.png", 630, 0.3939, "그림 1. 2026-11-27~29 조용필 공연 주말 예보(v2, 11/26 13:48 고정)와 실제 값. 남색 선은 예보 가운데 값, 띠는 80% 범위. 검은 선은 기관 실시간 값을 입출차 기록 기준으로 바꾼 실제 값(실선 환산 A: 새벽 보정, 점선 환산 B: 직선 보정), 점은 최대. 최대 대수(예보 → 실제 A·B): 금 2,390 → 2,133·2,362대, 토 2,525 → 1,926·2,158대, 일 2,615 → 2,280·2,564대. 예보는 공연 전 도착 시간대에 높았고(3-5 고칠 점 ①) 공연·퇴장 시간대에는 차이가 줄어듦."));
add(P("**이용 장면(11/29 일요일 예보 기준, 괄호는 실제 값)**", { keepNext: true, after: 40 }));
add(B0("**방문 전:** 15:00부터 2,000대를 넘는다는 예보(실제 A 16:10·B 15:50)를 보고 지하철(올림픽공원역 5·9호선)이나 이른 도착을 선택"));
add(B0("**공연 뒤:** 퇴장 시작 19:20(실제 19:30) 때 2,229대 → 30분 뒤 1,402대 → 60분 뒤 602대(실제 A 1,783 → 1,215 → 630대). 퇴장이 몰리는 첫 한 시간을 지나 출발하면 덜 붐빔"));
add(B0("**출입문 선택:** 2025년 대형 공연일 기준 차의 90%가 빠지는 데 남2문 55분, 북2문 63분, 동2문 72분"));
add(B0("**다른 주차장:** 남3문 주차장(소마미술관)은 공연장까지 15분쯤 걷지만, 2025년 공연일에는 공연 중 16대 안팎만 있었고 공연 뒤 나간 차도 9대 안팎이라 퇴장 대기가 거의 없음"));

add(SUB("1-3. 활용사례 서비스 확인 방법"));
add(B0("**웹 서비스:** https://concert-parking-forecast.isohex.workers.dev/ (PC·모바일 브라우저, 설치 없음)", { align: AlignmentType.LEFT }));
add(B0("**소스·자료:** https://github.com/hyeonjun-L/concert-parking-forecast (MIT 라이선스) — 분석 스크립트(analysis/), 예보 파일(forecast/, 12월 묶음은 forecast/sets/), 검증 기준(verification_plan.md, 묶음별 plan.md), 화면(web/), 장소 사전(spatial/places.geojson)", { align: AlignmentType.LEFT }));
add(B0("**예보 고정 확인:** 공연 전에 기록한 예보 파일의 SHA-256 값으로 제출 파일이 고치지 않은 원본인지 확인 가능(11/27~29 v2 CSV: 0cf8621e…e47c5, 채점 스크립트: ab25ca23…00b79, 12월 묶음은 3-6 표)"));

// ---- 2. 독창성 ----
add(SEC("2. 활용사례의 독창성"), SUB("2-1. 활용 공공데이터"));
add(T([1150, 2900, 2600, 2988], ["구분", "데이터(제공)", "규모·기간", "쓰임"], [
  [["기관", "공공데이터"], "**올림픽공원 주차장 입출차정보(전체구역)** — 한국체육산업개발, 문화공공데이터광장 API_CPM_008", "2025년 2,411,225건(차 1대의 입구·입차 시각·출구·출차 시각). 예보 v2는 1,350,000건 사용", "10분 단위 주차대수 복원, 공연 차량 분리, 문별 흐름"],
  [["기관", "공공데이터"], "**차량·공연·날씨 연계 데이터** — 한국체육산업개발, API_CPM_009", "2025년 시간 단위 7,803건", "공연일 판정, 공연명·관람객 규모"],
  [["기관", "공공데이터"], "**실시간 주차현황** — 한국체육산업개발(공공데이터포털 등록, 누리집 제공)", "2026-11-25 20:20부터 5분 간격 수집(12/21까지)", "예보 채점의 정답지, 단위 환산"],
  [["기관", "누리집"], "**주차장 예상 이용률 서비스** — 한국체육산업개발", "2026-11-25부터 매시 저장", "기존 예보와 비교"],
  [["기관", "누리집"], "**올림픽공원 안내도·주차 안내·일정 안내** — 한국체육산업개발", "출입문 11곳, 주차 구역 8곳, 공연장·경기장", "출입문·주차 구역 위치, 공연장별 가까운 구역·면수, 공연 일정"],
  ["타 기관", "**KOPIS 공연시설별 통계·공연상세** — 예술경영지원센터", "2025년 일별 조회 368회, 올림픽공원 공연장 585건(237일)", "공연별 판매 수 → 차량 수, 공연 시간"],
  ["기타", "**OpenStreetMap** — OpenStreetMap 기여자(ODbL)", "공연장·출입문·지하철 출입구", "위치 기준점(© OpenStreetMap contributors)"],
], { align: [AlignmentType.CENTER], firstColFill: true }));
add(note("※ 같은 기관의 공연행사정보(2,502건)·대관정보(717건) API도 확인했으며, 운영 단계에서 공연 일정 자동 수집에 사용 예정."));

add(SUB("2-2. 사례를 활용하게 된 배경 및 활용 우수성"));
add(P("**① 배경**", { keepNext: true, after: 40 }));
add(B0("올림픽공원에는 KSPO DOME, 티켓링크 라이브 아레나(핸드볼경기장), 올림픽홀, 우리금융아트홀 등 공연장이 모여 있어, 2025년 입출차 기록에서 저녁 공연 뒤 퇴장 물결이 300대 이상인 날만 107일임"));
add(B0("대형 공연이 끝나면 2,000대 안팎이 한 시간 남짓 사이에 본 주차장 출입문 세 곳으로 몰림"));
add(B0("기관은 ‘올림픽공원 주차장 예상 이용률 서비스’로 **주말 공연 시간대 4시간의 혼잡 정도를 30분 간격**으로 미리 알려 주고 있음. 11/28·29는 그 시간대가 모두 112%로 표시되었고(11/25~26 매시 확인), 평일인 11/27(금) 공연과 공연 뒤 언제·어느 문으로 빠지는지는 다루지 않음 → 이 빈 곳을 같은 기관 데이터로 채우는 것이 출발점"));
add(P("**② 공공데이터의 활용 빈도·비중·가공 가능성**", { keepNext: true, after: 40, before: 60 }));
add(B0("**입출차정보(비중 가장 큼):** 차 한 대의 입구 문·입차 시각·출구 문·출차 시각을 ‘머문 구간’으로 바꿔 겹쳐 세면, 그 시각 주차장 안의 차 수를 10분 단위로 복원할 수 있음. 실시간 합계만으로는 알 수 없는 과거 공연일의 곡선과 문별 흐름을 얻음"));
add(B0("**연계 데이터:** 공연일 판정과 공연명 연결. 관람객 수 값은 좌석 수에 가까워 규모 참고로만 쓰고, 실제 판매 규모는 KOPIS로 보완"));
add(B0("**KOPIS:** 공연장별 판매 수로 공연마다 차량 수를 다르게 잡음(판매 100장당 공연 차량: 나훈아 2025.1 15.2대, god 2025.12 13.4대)"));
add(B0("**실시간 주차현황:** 5분 간격으로 저장해 채점에 씀. 거의 빈 새벽에도 1,083대로 나와 기록 기준보다 약 900대 높은 점을 확인하고, 환산 규칙을 미리 정함"));
add(B0("**재사용:** 10분 주차대수, 공연 차량 표준 곡선, 문별 흐름 표, 장소 사전(GeoJSON 34곳)을 파일로 공개해 기관과 다른 서비스가 다시 쓸 수 있음"));
add(P("**③ 다른 서비스와의 차별점(우수성) 및 창의적인 점**", { keepNext: true, after: 60, before: 60 }));
add(T([1700, 3700, 4238], ["구분", "기관 예상 이용률 서비스(현재)", "공연일 주차 예보"], [
  ["대상 날", "주말 공연일", "주말·평일 공연일"],
  ["시간", "공연 시간대 4시간, 30분 간격", "06시~다음 날 02시, 10분 간격"],
  ["값", "공연 시간대 혼잡도(11/28·29는 모두 112%)", "시각마다 다른 값 + 80% 범위, 실시간 값 비교"],
  ["퇴장", "다루지 않음", "퇴장 시작, 30·60·90분 뒤 남는 차"],
  ["출입문", "다루지 않음", "동2·남2·북2문 비중, 빠지는 시간"],
  ["공연 규모", "공연 정보 표시", "KOPIS 판매 수 × 판매 100장당 차량"],
  ["다른 주차장", "다루지 않음", "걷는 시간, 2025년 공연일 기록"],
  ["정확도", "참고용임을 안내", "공연 전 예보 고정 → 실측 채점 결과 공개"],
], { firstColBold: true, firstColFill: true }));
add(gap(60));
add(B0("**퇴장 물결을 기록에서 분리:** 대형 공연 5일의 공연 차량은 공연 시작 131분 전(중앙값)에 도착하고, 퇴장 시작 26분 뒤 절반, 55분 뒤 90%가 빠짐 → 공연마다 다른 시작 시각에 맞춰 곡선을 옮겨 씀"));
add(B0("**공간 패턴 확인:** 주차장이 찰수록 남2문으로 나가는 비중이 커짐(상관 0.80, 그림 2 가). 평소 저녁 15% → 공연일 평균 23% → 11/27~29 예보 37~38%"));
add(B0("**공연 전 고정 후 채점:** 예보와 채점 기준을 공연 전에 파일로 고정하고 SHA-256 값을 남겨, 결과를 고치지 않고 그대로 공개"));
add(FIGURE("fig4_evidence.png", 630, 0.3864, "그림 2. (가) 2025년 공연일 107일의 퇴장 물결 크기와 남2문 출구 비중. (나) KOPIS 판매 100장당 공연 차량: 2025년 기록으로 계산한 값과 11/27~29 예보에 쓴 가정(범위 포함). 판매 수는 연계기관 발권분 기준이라 실제 관객 수와 차이가 있을 수 있음."));

// ---- 3. 구체성 ----
add(SEC("3. 활용사례의 구체성"));
add(P("**3-1. 처리 흐름**", { keepNext: true, after: 40 }));
add(B0("기관 공공데이터 3종과 누리집 정보, KOPIS를 ①~⑤ 단계로 가공해 예보를 만들고, ⑥ 공연 전에 고정한 예보를 실측 값으로 채점함(그림 3)", { keepNext: true }));
add(B0("모든 단계는 분석 스크립트(analysis/)로 다시 실행할 수 있고, 서비스키가 필요한 수집 단계와 분석 단계를 나눠 키가 파일에 남지 않게 함"));
add(FIGURE("fig1_flow.png", 630, 0.4621, "그림 3. 데이터에서 예보·검증·화면까지의 흐름. ①~⑤는 분석 스크립트(analysis/)로 같은 결과를 다시 만들 수 있음."));
add(P("**3-2. 예보를 만드는 방법**", { keepNext: true, after: 60 }));
add(T([2100, 7538], ["단계", "하는 일과 핵심 값"], [
  ["① 주차대수 복원", "동2·남2·북2문으로 들어온 차의 입차~출차 구간(0~7일)을 10분 단위로 겹쳐 셈. 1~3월은 받은 비율(59~91%)로 환산, 10~12월은 하루치가 온전한 날만 사용"],
  ["② 공연 차량 분리", "공연일마다 퇴장이 가장 가파른 60분의 시작(퇴장 시작)을 찾고, 그 뒤 두 시간 안에 나간 차에서 평소 같은 시간에 나가는 차를 뺌"],
  ["③ 표준 곡선", "대형 공연 5일(나훈아 3일, 태연, god)의 공연 차량을 겹침: 도착 중앙값 공연 시작 131분 전(25~75%: 205~74분 전), 늦게 오는 차 14.9%, 퇴장 시작 뒤 26분에 절반·55분에 90%"],
  ["④ 공연별 차량 수", "KOPIS 판매 수 × 판매 100장당 차량. 조용필: 회당 9,957장(2026년 1월 같은 공연장 3회) × 14대 → 1,400대(1,050~1,650). 다이나믹 듀오: 올림픽홀 2,452석 × 11.5대 → 280대(150~400)"],
  ["⑤ 예보와 범위", "요일별 바탕 곡선 + 공연마다 (차량 수 × 표준 곡선). 바탕은 금: 2025년 10~12월 행사 없는 평일 10일 중앙값, 토·일: 2025년 저녁 공연일(토 9일·일 7일)에서 공연 차량을 뺀 평균. 80% 범위는 닮은 날 재현 오차(평일 저녁 126대, 토 170대, 일 156대)와 차량 수 범위를 합침"],
], { firstColBold: true, firstColFill: true }));
add(gap(100));
add(P("**3-3. 11/27~29 예보(v2, 11/26 13:48 고정)**", { keepNext: true, after: 60 }));
add(T([2338, 2433, 2433, 2434], ["구분", "11/27(금)", "11/28(토)", "11/29(일)"], [
  ["조용필(KSPO DOME) 시작", "19:00", "18:00", "17:00"],
  ["다이나믹 듀오(올림픽홀) 시작", "20:00", "18:00", "17:00"],
  ["최대 예상(80% 범위)", "2,390대(2,020~2,760) 21:00", "2,525대(2,150~2,900) 17:30", "2,615대(2,205~3,026) 16:30"],
  ["2,000대 넘는 시간", "17:30~21:20", "15:40~20:20", "15:00~19:30"],
  ["퇴장 시작", "21:20", "20:20", "19:20"],
  ["퇴장 시작 → 30분 → 60분 뒤", "2,195 → 1,355 → 643대", "2,050 → 1,179 → 406대", "2,229 → 1,402 → 602대"],
  ["기관 예보", "없음", "17~21시 모두 112%", "16~20시 모두 112%"],
], { firstColBold: true, firstColFill: true, align: [AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER] }));
add(note("※ 같은 주말 우리금융아트홀 공연(최현우)은 2025년 연계 데이터에 관객 수가 거의 없어 바탕 곡선에 포함된 것으로 봄. 예상 주차대수는 입출차 기록 기준이며, 실시간 값과는 환산해 비교함."));

add(P("**3-4. 문별 퇴장 예보**", { keepNext: true, after: 40, before: 80 }));
add(B0("2025년 공연일 107일의 공연 뒤 출구 비중은 동2 43.2%, 남2 23.2%, 북2 33.6%(평소 저녁 42.7%, 14.9%, 42.4%). 들어온 문으로 나가는 차는 55%(평소 저녁 69%)로, 공연 날에는 다른 문으로 나가는 차가 늘어남"));
add(B0("퇴장 물결 크기로 문별 비중을 예측(남2문 비중 = 0.065 + 0.152 × 물결/1,000대). KOPIS 공연장별 판매를 더해도 설명력은 거의 같아(오차 표준편차 0.041 → 0.039) 물결 크기만 씀"));
add(T([1438, 2000, 2000, 2000, 2200], ["출입문", "11/27(금)", "11/28(토)", "11/29(일)", "절반 · 90% 빠지는 시간"], [
  ["동2문", "30% · 626대", "31% · 623대", "31% · 625대", "36분 · 72분"],
  ["남2문", "38% · 792대", "37% · 736대", "37% · 761대", "28분 · 55분"],
  ["북2문", "32% · 661대", "32% · 638대", "32% · 649대", "31분 · 63분"],
], { firstColBold: true, firstColFill: true, align: [AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER] }));
add(note("※ 빠지는 시간은 2025년 퇴장 물결 1,500대 이상 공연일의 문별 중앙값. 실시간 값이 세 문 합계뿐이라 문별 예보는 실측으로 따로 검증하지 못함(5. 추가 개방 의견)."));
add(B0("**다른 주차장(서2·서1·남3·남4문):** 들어온 문으로 나간 차가 99.8% 이상인 별도 주차장. 2025년 공연일 53일 중앙값으로 공연 중 차가 12~136대, 공연 뒤 나간 차가 9~31대뿐이라 공연장까지 15~20분 걷는 대신 퇴장 대기가 거의 없음(본 주차장은 1,398대가 나가고 90%가 빠지기까지 55~72분). 실시간 값이 없어 화면에는 ‘2025년 기록’으로만 안내", { before: 60 }));
add(FIGURE("fig3_gates.png", 630, 0.6212, "그림 4. 11/28(토) 문별 퇴장 예보. 큰 공연이 끝나면 남2문 쪽 비중이 커지고, 남2문이 가장 빨리 빠짐. ‘절반·90%’는 퇴장 시작부터 그 문으로 나갈 차의 절반·90%가 빠지기까지 걸린 시간(2025년 대형 공연일 중앙값). 출입문·주차 구역 위치는 올림픽공원 안내도를 OpenStreetMap에 맞춘 개략 위치(약 100m 오차), 연한 면은 출입문을 이은 개략 경계."));

add(P("**3-5. 검증 방법과 결과**", { keepNext: true, after: 40, before: 80 }));
add(B0("예보 v2 파일, 검증 기준(verification_plan.md), 채점 스크립트(verify.py)를 첫 공연 전에 고정하고, 퇴장 창이 끝나면 실시간 값으로 채점함(금은 11/28, 토·일은 그날 밤 채점, 11/30 결과 파일 저장)"));
add(B0("실시간 값은 새벽 값 차이를 빼는 덧셈 환산(A)과 공연 없는 날로 맞춘 직선 환산(B)으로 각각 바꾸고, 둘 다 기준 안이면 ‘맞음’, 하나만이면 ‘환산에 따라 다름’, 둘 다 밖이면 ‘틀림’으로 판정"));
add(gap(40));
add(T([1450, 2300, 1300, 1530, 1529, 1529], ["핵심 결과", "지표", "기준", "11/27(금)", "11/28(토)", "11/29(일)"], [
  [{ t: "① 언제 빠지나", rowSpan: 2 }, "퇴장 시작 시각", "±20분", ["21:20 → 21:30", "**맞음**"], ["20:20 → 20:40", "**맞음**"], ["19:20 → 19:30", "**맞음**"]],
  [null, "절반 빠지는 시간", "±15분", ["30 → 40분", "**맞음**"], ["30 → 30분", "**맞음**"], ["40 → 40분", "**맞음**"]],
  ["② 얼마나 채우나", ["금: 금−목 공연분", "토·일: 공연 차량 수"], "±25%", ["1,488 →", "A 1,263대", "B 1,406대", "**맞음**"], ["1,629 →", "A 1,317대", "B 1,542대", "**맞음**"], ["1,629 →", "A 1,218대", "B 1,441대", "**환산에 따라 다름**"]],
  ["③ 기관 예보와 비교", ["기관 예보 시간대 평균 절대 오차", "(본 서비스·기관)"], ["A·B 모두", "더 작으면 나음"], ["해당 없음", "(평일 기관 예보 없음)"], ["17~21시", "A 398·289대", "B 226·289대", "**환산에 따라 다름**"], ["16~20시", "A 358·450대", "B 136·450대", "**맞음**"]],
], { firstColBold: true, firstColFill: true, align: [AlignmentType.LEFT, AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER] }));
add(note("※ 칸 안은 ‘예보 → 실제’. 시각 지표는 환산과 상관없고, 수준 지표는 실시간 값을 환산 A·B로 바꿔 둘 다 기준 안이면 맞음, 하나만 안이면 환산에 따라 다름, 둘 다 밖이면 틀림. ③은 본 서비스·기관 예보의 평균 절대 오차(대)."));
add(P("**결과와 고칠 점**", { keepNext: true, after: 40, before: 60 }));
add(B0("**사흘 결과:** 핵심 지표 11칸 중 맞음 9, 환산에 따라 다름 2(토 ③, 일 ②), 틀림 0. 퇴장 시작은 사흘 모두 실제가 10~20분 늦었고, 절반 빠지는 시간은 0~10분 차이. 참고 지표 중 공연 중 평균과 금요일 공연 차량 수는 맞았고, 차는 시각은 금·토 틀림(실제가 50·70분 늦음)"));
add(B0("**고칠 점 ① 오후에 예보가 높음:** 사흘 모두 오후에 실제 값이 두 환산 모두 80% 범위 아래였음(금 14:40~17:30, 토 13:30~17:30, 일 12:00~15:30, 예보가 A 기준 290~790대, B 기준 160~630대 높음). 공연 차량이 예보보다 늦게 오고 주말 오후 바탕도 높게 잡힌 것으로 봄"));
add(B0("**고칠 점 ② 공연 차량 수:** 공연분 예보(1,488·1,629·1,629대)가 실제(A 1,218~1,317대, B 1,406~1,542대)보다 6~34% 많았음 → 조용필 공연의 판매 100장당 14대 가정이 높았던 것으로 봄. 공연 차량을 약 11% 적게 잡아 함께 고정한 참고 판 v1은 범위 적중 A 63%·B 70%로 v2보다 나았음", { align: AlignmentType.LEFT }));
add(B0("**고칠 점 ③ 퇴장과 범위 폭:** 실제 퇴장이 10~20분 늦게 시작해 퇴장 시작 40~70분 뒤에는 실제 값이 범위 위였음. 14~24시 10분 값 183개 중 80% 범위 안에 든 비율은 A 52%·B 63%로 목표 80%보다 낮음 → 2026년 실측 오차를 범위에 더함"));
add(B0("**반영 방법:** 위 세 가지를 고친 v3를 11/29 23:32에 12월 세 묶음 모두 새 파일로 고정(해시 공개)하고, v2는 지우지 않고 나란히 채점(3-6)"));

add(P("**3-6. 12월 공연 예보(v2 11/28 17:03, v3 11/29 23:32 고정)**", { keepNext: true, after: 40, before: 80 }));
add(B0("12월 3묶음 8일 예보를 공연 전에 고정: 같은 방법의 v2(11/28)와 11/27~29 결과로 고친 v3(11/29). v3를 주 예보, v2를 참고로 함께 채점하고 검증 기준은 11/27~29와 같음(묶음별 plan.md)"));
add(B0("**v3 고침:** 같은 가수 2025년 기록이 없는 공연(이승철·비·박지현·자우림·XIA)은 도착 50분·퇴장 10분 늦추고 공연 차량 ×0.9, 모든 날은 토·일 낮 바탕 −100대·범위 +60대. 11/27~29에 다시 적용하면 평균 제곱근 오차(RMSE) 314 → 141대, 적중률 A 88%·B 93%(같은 사흘로 고른 값), 이틀로 고르고 남은 하루로 확인한 RMSE는 213·391·312 → 160·154·111대", { keepNext: true }));
add(gap(40));
add(T([1150, 2450, 1250, 1900, 1250, 1638], ["묶음", "주 공연(KSPO DOME)", "시작", "v3 예보 최대", "v3 퇴장 시작", "SHA-256(CSV)"], [
  ["12/4~6", ["이승철 40주년 콘서트", "공연 차량 1,260대(940~1,480)", "+ 올림픽홀 비"], ["금 19:00", "토 16:00", "일 16:00"], ["2,012대 21:00", "2,479대 17:00", "2,414대 16:30"], ["21:20", "18:20", "18:20"], ["v3 7d19b050…", "v2 0e42ddfa…"]],
  ["12/12~13", ["다비치 콘서트", "공연 차량 1,440대(960~1,920)", "+ 올림픽홀 박지현"], ["토 18:00", "일 17:00"], ["2,539대 17:20", "2,601대 16:30"], ["21:00", "20:00"], ["v3 ebacfda8…", "v2 2775d331…"]],
  ["12/18~20", ["DAY6 콘서트", "공연 차량 1,040대(780~1,300)", "+ 올림픽홀 자우림, 핸드볼경기장 XIA"], ["금 19:00", "토 18:00", "일 17:00"], ["2,150대 20:00", "2,319대 17:30", "2,411대 17:00"], ["22:40", "21:30", "20:30"], ["v3 dc7a4b8c…", "v2 4bad4ff6…"]],
], { firstColBold: true, firstColFill: true, keepTogether: false, align: [AlignmentType.CENTER, AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER, AlignmentType.CENTER] }));
add(note("※ SHA-256은 forecast_v3.csv·v2.csv 앞 8자리(전체는 plan.md). 공연 차량은 v3 값(v2 이승철 1,400대). 퇴장 시작은 채점에 쓰는 값(곡선이 가장 가파르게 줄기 시작하는 시각)으로 화면과 같음. 퇴장 가정: 다비치·DAY6는 같은 가수의 2025년 KSPO DOME 공연 기록(공연 시작 180분·220분 뒤), 이승철은 같은 투어 공연 시간 120분. 판매 규모: 이승철은 조용필과 같은 회당 9,957장, 다비치 12,000장(첫 360도 무대로 가정), DAY6는 2025.12 같은 이름 공연의 하루 약 13,000장. 판매 100장당 차량은 같은 가수 기록이 있으면 그 값(다비치 12대, DAY6 8대), 없으면 11/27~29와 같은 값(KSPO DOME 14대, 다른 공연장 11.5대)."));

add(P("**3-7. 서비스 화면 구성**", { keepNext: true, after: 40, before: 80 }));
add(B0("한 화면 구성: 공연 묶음·날짜 선택 → 그날 공연(공연 차량 수) → 답(언제 붐비나, 언제 빠지나, 어느 문) → 시간대별 예보 곡선과 실시간·실제 값(범위를 벗어나면 알림) → 지도(출입문 3곳 퇴장 비중·빠지는 시간) → 다른 주차장 → 검증 기록(판정 수, 80% 범위 적중률) → 출처·한계"));
add(B0("출처 표시: KOPIS 자료는 ‘연계기관 발권분 기준’ 안내, 지도는 ‘© OpenStreetMap contributors’ 표시"));
add(FIGURE("fig5_screen.png", 630, 0.5172, "그림 5. 서비스 화면(11/29 공연이 끝난 뒤). 남색 선은 예보와 80% 범위, 검은 실선·점선은 실제 값(환산 A·B). 아래 표는 최대·붐비는 시간·퇴장 시작을 예보·실제로 견줌. 공연 카드에는 예보에 더한 공연 차량 수, 지도에는 문별 퇴장 비중이 나옴."));

add(P("**3-8. 한계와 대응**", { keepNext: true, after: 40, before: 60 }));
add(B0("입출차 기록 242쪽 중 135쪽 기준(예보 v1·v2, 11/28 현재 141쪽 받음) → 나머지를 받으면 같은 스크립트로 다시 계산"));
add(B0("실시간 값이 약 900대 높음(장기 주차의 출차 미기록 추정, 기관 API 설명과 일치) → 날마다 새벽 값으로 보정(환산 A)하고 공연 없는 날로 맞춘 직선 환산(B)도 함께 봄. 붐빌 때 두 환산이 110~240대 달라 기관 기준 공개를 제안"));
add(B0("퇴장 시각은 공연이 실제 끝난 시각에 크게 좌우됨 → 같은 가수의 지난 공연 기록으로 공연 시간을 정하고(12월 묶음), 공연별 실제 종료 시각을 쌓아 보정"));
add(B0("판매 100장당 차량 비율의 근거가 2025년 네 가수(나훈아·god·다비치·DAY6) 기록뿐 → 공연마다 채점해 관객층별 비율 표를 늘림"));

// ---- 4. 활용 적절성 ----
add(SEC("4. 사례의 활용 적절성"));
add(P("**방문객(관람객·공원 이용객)**", { keepNext: true, after: 40 }));
add(B0("몇 시부터 2,000대를 넘는지(붐비는 시간) 미리 알고 대중교통을 고르거나 도착 시각을 조정"));
add(B0("공연 뒤 언제 나가면 덜 붐비는지, 어느 문이 빨리 빠지는지 미리 알아 출차 대기 부담을 줄임"));
add(B0("공연과 상관없는 산책·운동 이용객도 공연 날 붐비는 시간을 피해 방문 계획"));
add(P("**기관(한국체육산업개발)**", { keepNext: true, after: 40, before: 60 }));
add(B0("시간대·출입문별 예보로 주차 안내 인력과 차량 유도를 배치하고 만차 안내 시점을 판단"));
add(B0("본 주차장이 가득 차는 시간에 남3문 등 여유 있는 주차장과 대중교통을 함께 안내해 차량을 분산"));
add(B0("기존 ‘예상 이용률 서비스’를 보완하는 데 활용(시각마다 다른 값, 평일 공연, 공연 뒤 퇴장 안내)"));
add(B0("공연이 겹치는 날(예: 금요일 저녁 KSPO DOME + 올림픽홀)의 주차 부담을 대관 일정 단계에서 미리 가늠"));
add(P("**지역·도시**", { keepNext: true, after: 40, before: 60 }));
add(B0("공연 직후 한꺼번에 나오는 차량을 시간과 출입문으로 나눠, 공원 주변 도로 정체와 대기 차량·불법 주정차를 줄이는 데 기여"));
add(B0("붐비는 시간을 미리 알려 지하철 등 대중교통 이용을 자연스럽게 유도"));
add(P("**공공데이터 생태계**", { keepNext: true, after: 40, before: 60 }));
add(B0("기관 공공데이터 3종과 누리집 정보, 타 기관 KOPIS를 연결한 분석 사례로, 스크립트를 공개해 같은 공공데이터를 받으면 누구나 다시 계산할 수 있음"));
add(B0("실제로 써 보며 찾은 품질 문제(실시간 값의 출차 미기록, 대량 내려받기 오류)를 개선 의견으로 돌려줌"));

// ---- 5. 실현가능성 ----
add(SEC("5. 실현가능성 및 기타"));
add(P("**추진 일정 및 개발·운영 계획**", { keepNext: true, after: 60 }));
add(T([1900, 1700, 4838, 1200], ["단계", "기간", "내용", "상태"], [
  ["1. 데이터·모형", "2026.11.25~26", "입출차 기록 수집·복원, 공연 차량 곡선, 예보 v1·v2, 검증 기준·채점 스크립트, 문별 흐름, 장소 사전", "완료"],
  ["2. 실측 검증·화면", ["2026.11.27", "~12.21"], "11/27~29 실측 채점(완료: 핵심 지표 11칸 중 맞음 9), 웹 화면 공개(Cloudflare Workers), 12월 공연 3묶음 예보 고정(v2 11/28, 고친 v3 11/29)과 공연별 채점", "진행"],
  ["3. 자동화", "2026.12~2027.2", "매일 자료 갱신(입출차·실시간·공연 일정), 예보 자동 생성, 공연마다 자동 채점, 입출차 기록 전량 반영", "계획"],
  ["4. 고도화", "2027.3~", "관객층별 차량 비율 표 보정, 문·구역별 실시간 값 연계(개방 시), 기관 누리집 연계 협의", "계획"],
  ["5. 운영", "~2028.12", "운영·유지보수, 공연별 채점 결과 공개, 원천 소스 제공", "계획"],
], { firstColBold: true, firstColFill: true, align: [AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.LEFT, AlignmentType.CENTER] }));
add(gap(80));
add(B0("**자료 처리:** Python 스크립트(표준 라이브러리·numpy)가 예보 파일(CSV·JSON)과 화면용 자료를 만들고, 공연이 끝나면 같은 기준으로 채점. 지금은 직접 실행하며, 3단계에서 하루 한 번 자동 실행으로 바꿈"));
add(B0("**화면:** React·TypeScript 정적 웹 페이지(PC·모바일)와 OpenLayers 지도. Cloudflare Workers에 배포했고, Workers 예약 실행이 5분마다 기관 실시간 값을 받아 Cloudflare D1에 저장하면 화면이 그 값을 새벽 보정값으로 바꿔 보여 줌(11/29 확인). 서비스키는 Cloudflare 비밀 값에만 보관"));
add(P("**서비스 유지 계획(2028년까지 운영 가능 여부)**", { keepNext: true, after: 40, before: 80 }));
add(B0("**운영 가능(2028년 12월까지).** 실시간 값 수집은 지금도 Cloudflare 예약 실행으로 사람 손 없이 돌고 있음. 예보 생성·채점·화면 자료 갱신은 지금 직접 실행하며, 3단계(2026.12~2027.2)에서 하루 한 번 자동 실행과 실패 알림을 붙일 계획"));
add(B0("공연마다 채점 결과가 쌓여 예보 품질을 계속 확인하고, 기준을 벗어나면 차량 비율과 곡선을 다시 맞춤"));
add(B0("원본 자료를 날짜별로 보관해 기관 API가 바뀌어도 다시 계산 가능. 외부 유료 서비스에 기대지 않는 단순한 구조라 수상 시 원천 소스를 그대로 넘기고 기관 서버로 옮길 수 있음"));
add(P("**추가 개방이 필요한 공공데이터 의견**", { keepNext: true, after: 40, before: 80 }));
add(B0("**실시간 주차현황의 출입문·주차 구역별 값:** 지금은 세 문 합계만 있어 문별 안내를 검증할 수 없음"));
add(B0("**‘주차장 혼잡도 정보’ 파일의 등록시간:** 분·초 자리에 월·일이 들어감(예: 2026-01-10 → 16:01:10)"));
add(B0("**실시간 주차현황의 장기 주차 처리 기준(또는 보정 값):** 거의 빈 새벽에도 기록 기준보다 약 900대 높게 나옴"));
add(B0("**다른 주차장(서1·서2·남3·남4문)의 실시간 주차현황:** 본 주차장이 찰 때 빈자리가 있는 곳으로 안내하려면 필요"));
add(B0("**입출차정보의 연·월 단위 파일 내려받기:** API 시간 초과(504)가 반복되어 242쪽 중 141쪽만 받음"));
add(B0("**공연·대관 일정의 시작·종료 예정 시각, 좌석 수(또는 예상 관객) 항목:** 예보 자동화에 필요"));
add(B0("**출입문·주차 구역 좌표와 구역별 면수:** 지금은 안내도 화면 좌표를 맞춰 쓰고 있어 약 100m 오차"));
add(B0("**주차장 예상 이용률 서비스의 산출 방식과 과거 예보값:** 비교·개선에 활용"));

// =====================================================================
const doc = new Document({
  creator: "공연일 주차 예보",
  title: "공연일 주차 예보 기획서",
  styles: {
    // 기본값은 '최소'로 둠: 그림 문단은 그림 높이만큼 늘어나야 함(글 문단은 위에서 모두 '고정')
    default: { document: { run: { font: FONT, size: BODY }, paragraph: { spacing: { line: LINE_BODY, lineRule: LineRuleType.AT_LEAST } } } },
  },
  numbering: { config: [{ reference: "bul", levels: [
    { level: 0, format: LevelFormat.BULLET, text: "○", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 330, hanging: 330 } }, run: { font: FONT, size: 18 } } },
    { level: 1, format: LevelFormat.BULLET, text: "-", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 620, hanging: 220 } } } },
  ] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 1134, right: 1134, header: 425, footer: 425 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["- ", PageNumber.CURRENT, " -"], size: 17, color: "777777" })] })] }) },
    children: [
      topHeader,
      H1("○ 기획 요약서 (1장 이내)"),
      summaryBox,
      ...detail,
    ],
  }],
});
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(process.argv[2] || "/home/claude/plan/out.docx", buf);
  console.log("written");
});
