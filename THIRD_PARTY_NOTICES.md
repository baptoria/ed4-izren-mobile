# 이즈렌 모바일 웹 실행기 v1.0.0-rc.2

기존 [오픈소스 안내](docs/licenses/NOTICE.html)와 각 파일의 기여자 표기를 유지합니다. [GPL v2](LICENSE) · [에뮬레이터](docs/licenses/emulators-GPL-2.0.txt) · [DOSBox](docs/vendor/experimental/izren-r7/DOSBOX-COPYING) · [fflate MIT](docs/licenses/fflate-MIT.txt) · [idb ISC](docs/licenses/idb-ISC.txt)

## 현재 후보 재구성

- [변경 소스와 빌드 절차](docs/sources/izren-pages-source.zip)의 BUILD.md를 먼저 읽으세요. 런처, R8.6까지의 엔진 변경, R8.7 호스트, R9 계열 로딩·저장과 공개 경로 처리를 포함합니다.
- [엔진 기반 코드](docs/sources/emulators-0.73.8-phase9-8k-source.zip)에서 R8.6을 만든 뒤 R8.7 호스트를 묶습니다. [실행 엔진 안내](docs/vendor/experimental/izren-r7/SOURCE.txt)와 [공통 워커 정보](docs/izren-r7-worker.json)를 참조하세요. R7은 호환 경로 이름입니다.
- [기존 런처 원본](docs/sources/ed4-mobile-source.zip), [emulators 0.73.8 원본](docs/sources/emulators-0.73.8-source.zip), 개별 단계별 패치와 [R9.1 저장 감시 코드](docs/sources/izren-r91/watch.js)는 개발 이력입니다. 과거 단독 스크립트는 당시 작업 트리를 참조합니다. 현재 버전은 통합 ZIP의 절차를 따릅니다.
- 원작, 패치, 게임 음악과 그림은 별도로 준비해야 합니다. 이 문서는 게임의 재배포 권한을 부여하지 않습니다.

## 파일 검증

Python 3.10 이상과 Node.js 22.12 이상에서 저장소 루트의 `python tools/check.py`를 실행합니다. 정적 파일이 변경되면 버전 표시, 워커 정보와 내부 해시, docs/build-manifest.json의 files 목록을 먼저 고칩니다. 새 식별자를 지정해 `python tools/check.py --refresh v100rc3`를 실행한 뒤 읽기 전용 검사를 반복하세요. 줄바꿈이나 배포 파일 바이트를 자동 변환하지 마세요.
