# 면허 한 번에

1종 보통 면허의 학과·기능·도로주행을 한곳에서 준비하는 개인 학습 앱이에요. 로그인과 서버가 없고, 기록은 기기 안(IndexedDB)에만 저장돼요.

## 실행

    npm install
    npm run dev        # 개발용, http://localhost:5173
    npm run build      # 배포용 파일을 dist/ 에 만들기
    npm run preview    # 만든 파일 확인, http://localhost:4173 (오프라인 기능은 여기서만 동작)
    npm test           # 채점·간격 반복·백업·데이터 검사

## 배포

주소: https://yang888271-hub.github.io/driving-license-study/

`main`에 푸시하면 GitHub Actions가 테스트와 빌드를 거쳐 자동으로 배포해요. 앱이 바뀌면 홈 화면을 열 때 새 버전이 적용돼요.

## 데이터

| 파일 | 내용 | 만드는 법 |
|---|---|---|
| `public/data/questions.json` | 학과 1,136문항(1~1000 보통, 1001~1136 대형·특수) | `.venv/bin/python scripts/build_questions.py` |
| `public/assets/q/*.webp` | 문항 그림 | 위와 같음 |
| `public/data/skill_test.json`, `road_test.json` | 별표 24·26 채점기준 | `.venv/bin/python scripts/build_criteria.py` |

원본은 저장소에 넣지 않았어요. 아래 출처에서 받아 `raw/`에 두고 실행해요. 준비: `python3 -m venv .venv && .venv/bin/pip install pymupdf pillow`

- **문제은행이 바뀌면**: 새 PDF만 `raw/`에 남기고, `build_questions.py`의 `BANK_DATE`·`SOURCE`와 `qtype()`의 번호 구간을 확인한 뒤 실행해요. 결과는 `build_report.txt`, 형식이 어긋난 문항은 `review_needed.csv`에 나와요. 문항 id는 번호 기준이라, 번호가 바뀌면 예전 오답 기록이 다른 문항을 가리킬 수 있어요.
- **법령이 바뀌면**: `build_criteria.py`의 표와 `REVISED`·`CHECKED`를 고치고, `tests/logic.test.ts`의 감점표도 맞춰요.

## 출처

- 학과: [한국도로교통공단 학과시험 문제은행](https://www.safedriving.or.kr/subExamBoard/selectSubExamBoardKorList.do?menuCd=MN-PO-1151)(2026-11-30 시행), [공공데이터포털 문제은행 CSV](https://www.data.go.kr/data/15100163/fileData.do)(정답 대조용). 문항과 그림의 권리는 한국도로교통공단에 있어요. 공단이 만든 앱이 아니에요.
- 기능·도로주행: 도로교통법 시행규칙 별표 24·26(2026-02-24 개정)
- 모의고사 유형별 문항 수·배점: 나무위키 '운전면허/대한민국/시험'(공식 문서로는 확인하지 못했고, 설정에서 바꿀 수 있어요)
