# data/market-map.json — 다음 주 시장 지도

매주 일요일 저녁 예약 작업이 이 파일을 새로 써요. 앱의 경제 탭과 달력(경제)이 읽어요.
형식 예시: `market-map.example.json`. 개인 정보(이름·금액·키)는 넣지 않아요 — 이 저장소는 공개예요.

| 필드 | 뜻 |
|---|---|
| version | 항상 1 |
| week_start / week_end | 다룰 주 월요일·금요일 (YYYY-MM-DD) |
| generated_at | 만든 시각 (ISO, +09:00) |
| theme | 이번 주 관심사 한 줄. 강조는 [대괄호] |
| holdings | 스윙 노트에서 보유 중(open)인 종목 이름 목록. 못 읽었으면 [] |
| events[] | 챙길 것, 최대 3개 |
| events[].id | `YYYY-MM-DD-종류` (방향 버튼 기억용, 주마다 고유) |
| events[].date | 한국 날짜 (미국 22:30 발표 → 그날, 새벽 04:00 → 다음 날) |
| events[].time_kst | "22:30" 같은 한국 시간, 모르면 "" |
| events[].title | 이벤트 이름 (예: 미국 11월 CPI) |
| events[].kind | cpi · fomc · earn · check · etc |
| events[].related | 이 이벤트와 관련된 보유 종목 (holdings 중에서) |
| events[].lines | 떠올릴 것 정확히 3줄, "조건 → 결과" 꼴, 핵심어는 [대괄호] |
| skip[] | 지나가도 되는 것: {date, title, note} |
| mood[] / swing[] | 분위기·스윙 체크 짧은 문장 |
| sources[] | {title, url} |

방향 버튼(유지·줄이기·늘리기·관망)은 파일에 넣지 않아요. 앱에서 직접 고르고, 고른 값은 시트 설정에 저장돼요.
