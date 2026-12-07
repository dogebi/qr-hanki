# Context Notes

- 플랫폼 선호는 사용자 답변으로 모바일 웹으로 확정했다.
- 시장 조사상 Gotcha Screen Translator는 iPhone에서 중국 앱/미니프로그램 화면 번역과 한국어를 지원한다고 안내하며 미국 App Store 월간 가격은 $9.99다. WeChat과 Alipay도 일부 미니프로그램에서 자체 번역을 지원한다.
- 웹/PWA는 다른 앱 화면을 가로채지 못한다. 일반 웹 QR은 웹 콘텐츠로 안내할 수 있고, 앱 전용 QR은 해당 앱으로 보내거나 사용자가 캡처 이미지를 가져오는 보조 흐름으로 제한한다.
- 이 MVP는 번역·주문 보조 도구다. 임의의 QR 주문을 대신 제출하거나 결제하지 않는다.
- 공용 어떤 QR에서도 주문 수수료를 자동으로 얻을 수는 없다. 수익 검증은 유료 여행 이용권이나 공개된 제휴 링크부터 하고, 식당 주문 수수료는 식당/주문 플랫폼 제휴가 생긴 뒤 별도 실험한다.
- 공개 QR의 실제 상점 메뉴를 실시간으로 읽거나 정확한 중국어 문장 전체를 온라인 번역하려면 OCR/번역 공급자 연동이 추가로 필요하다. 이번 MVP는 지원하지 않는 QR을 번역했다고 속이지 않고 안내한다.

## Verification

- `npm install` completed with 0 reported vulnerabilities.
- `npm run build` passed and produced a static PWA bundle, local Tesseract worker/core, and the Chinese OCR model.
- `node --check src/main.js`, `node --check public/sw.js`, and `node --check scripts/prepare-assets.mjs` passed.
- Playwright smoke flow passed on a 390x844 viewport: read a generated QR image and classify its URL, choose a menu item, update quantity/price, select a Chinese request phrase, copy the bilingual order, and OCR a Chinese menu screenshot. No browser errors remained after excluding Tesseract's non-fatal unsupported-parameter warnings.
- The camera permission flow was not exercised on a physical phone. Camera access needs HTTPS; OCR and QR image upload were exercised in the browser.
- Arbitrary OCR text is not automatically translated yet. A translation service must be selected and connected before production use.

## 디자인 및 배포 결정

- 1in8b.life의 종이색 배경, 차분한 녹색, 절제된 테두리와 읽기 쉬운 편집 구성을 참고했다. 해당 사이트의 문구나 레이아웃을 복제하지 않고 QR 주문 흐름에 맞춰 구성했다.
- 모바일 웹에서는 브라우저가 회전을 강제하지 않으므로, CSS가 가로 방향에서 넓은 두 열 레이아웃을 적용한다. 설치형 PWA에는 manifest의 `orientation: landscape`를 설정했다.
- `dogebi.github.io` 저장소는 이미 개인 사이트를 제공 중이라 변경하지 않는다. 새 공개 저장소 `dogebi/qr-hanki`와 경로 `https://dogebi.github.io/qr-hanki/`를 사용한다.
- GitHub Actions가 Node 22로 정적 번들을 만들고 Pages에 배포하도록 구성했다.

- GitHub 저장소 dogebi/qr-hanki에 4a592e8을 푸시했다. GitHub Actions 빌드와 Pages 배포가 통과했으며, 공개 URL은 HTTP 200과 가로 화면 확인을 통과했다.

## QR 카메라 버그 진단
- 사용자는 Chrome에서 `QR 스캔`을 눌렀으나 QR 코드 인식이 되지 않는다고 보고했다.
- 소스 확인상 `scanVideo`는 첫 `readyState < 2`에서 후속 반복 예약 없이 종료한다. 실제 브라우저 재현으로 이 경로가 원인인지 확인한 뒤 수정한다.
- Chrome 가상 카메라와 QR 프레임을 사용해 카메라 경로를 검증한다. 실제 기기/권한 상황은 브라우저 재현과 별개로 남을 수 있다.
- 수정 후 Chrome 기반 Edge의 가상 카메라에 `https://example.com/order?table=17` QR 영상을 공급했다. 첫 5개 영상 메타데이터 조회를 준비 전 상태로 지연시켜도 QR이 인식되고 페이지 오류가 없음을 확인했다.
- `node --check src/main.js`와 `npm run build`가 통과했다. 실제 휴대폰 카메라·권한 대화상자는 가상 카메라 검증과 별개로 확인하지 않았다.
