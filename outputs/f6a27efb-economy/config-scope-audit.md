# Template 2 — audit nguồn config CrystalFill

Read-only, 30/11/2026. Project: `/home/longvv/Project/crystal-fill-sort-puzzle`.

## Nguồn phải bao phủ để không bỏ sót tính năng lớn

| Nguồn | Phạm vi nên đưa vào sheet | Ghi chú |
|---|---|---|
| `js/config.js:5` | Toàn bộ `BR.CONFIG`, kể cả mảng rỗng và giá trị null | Nguồn central nhưng chưa bao phủ toàn bộ game. |
| `horus-game.json` | Manifest game, products, ads placement, local remoteConfig seed | SDK/build/platform metadata nên nhóm riêng; không gọi đây là giá Firebase đang live. |
| `js/difficulty-data.js:10` | `BR.DIFFICULTY_DATA` gồm version, threshold, tutorialCount, unlock, cols, rules, scoring, gen, tierGen | Đây là dữ liệu đã author/export từ tool, có tác dụng gameplay. Không được lấy `RULES_DEFAULT` trong difficulty.js thay thế. `levels` là dãy độ khó từng màn; có thể giữ một config array với toàn bộ data hoặc bảng level riêng. |
| `js/render-core.js:96` | `LOOK_DEFAULT` | Bộ config góc nhìn, cỡ xe, khoảng cột/hàng, ánh sáng/bóng, offset/scale UI. Khác `CONFIG.look`, và được developer tool chỉnh. |
| `js/edits-data.js` + `js/level-edit.js:18` | Ít nhất `BR.EDITS_DATA.look`, `rev` và quy tắc overlay | Layout/ánh sáng đi kèm bản build có thể override `LOOK_DEFAULT`. Không cần flatten mọi xe của mọi level để audit config hệ thống. |
| `js/audio.js:16` | `SFX_LEVEL`, `HARD_VOL`, `SUPER_VOL`, `SORT_LOW`, `SORT_TOP`, `GEM_NOTE`, `SFX_VOL` | Các tuning âm thanh game-owned nằm ngoài CONFIG; `ALT` chứa hàm synth, nên liệt kê lựa chọn variant thay vì biến mã hàm thành config data. |
| `js/i18n.js:11` | `LANGS` | Danh sách và thứ tự ngôn ngữ hỗ trợ (14 lựa chọn) khác manifest languages. Không cần chép toàn bộ dictionary dịch. |
| `js/remote-defs.js:11` | Path mapping + note/unit/scope cho từng remote key | Danh mục metadata, KHÔNG phải bản config độc lập chứa default. File này không được load trong index.html. |

## Các tuning bổ sung nếu scope thật sự là tất cả config game-owned

- `js/levelgen.js:110`: `DEFAULT_BANDS`, `HUMAN_EPS` (line300), `DEFAULTS` (line451) và `MODEL` (line868). Chỉ là tuning công cụ tạo/calibrate level, không phải tham số trực tiếp user đang chơi. File vẫn được load bởi index.html:117.
- `js/difficulty.js:25`: `RULES_DEFAULT`; line56 `SCORING_DEFAULT`; line103 `TEMPLATES` (đặc biệt `.defaults`); line65 `GEN_KEYS`; `MECHANICS` line81. Nhóm fallback/tool templates riêng, tránh làm trùng lẫn với data active.
- `js/levels.js:69`: `SNAP_SAME`, `SNAP_ALT`, `SNAP_DETAIL`; line177 `SHOWN_GAP`, line179 `TILE_GAP`, line181 `OWN_GAP`; line946 `QUICK_MIN_CELLS`. Đây là ngưỡng xử lý màu/tranh thực.
- `js/render-core.js:63`: `HUD_FRAC`; line67 `QUALITY`; line71 `MAX_PIXELS`; line72–83 các GEM/VAC shading constants. Nhóm render/quality riêng nếu muốn bao phủ tuning hardcoded.
- `js/haptic.js:12`: `GAP=45ms`; `js/queue-view.js:13`: `PAN=0.6s`; `js/fx.js:11`: `FW_GAP=0.34s` và bảng màu/vị trí pháo hoa.
- `js/tutorial.js:208` `SCRIPTS`, line545 `BOOSTER_SCRIPTS`, line625 `HAND_T=2.4s`, line667 `BLINK_HZ=2`. Kịch bản là nội dung hướng dẫn; không nhầm với config tutorial central.
- `js/level-json.js:18`: `MAX_SIDE=48`, `MAX_COLS=5`, `MAX_CARTS=200` là giới hạn schema/validation.
- `js/tracking.js:13`: `MAX_NAME=40`, line14 `MAX_STR=100`, line15 `MAX_PARAMS=25`; nhóm telemetry limits.
- `js/horus.js:18`: `AD_WAIT_MS=3000ms`, line19 `AD_LIGHT_MS=120000ms`; `NOADS_OFFER` line32 (`id`, `once`) là config offer nội bộ.

Không thể khẳng định mọi numeric literal trong mọi implementation file đều là config. Nếu chỉ xuất central + manifest, nên ghi rõ phạm vi đó và đừng gọi đã bao phủ tuning ngoài central.

## Default khác runtime — phải ghi chú trong sheet

1. `js/config.js` cuối file có `Object.assign` override `look.tile/panel/frame` trừ khi URL `?board=old`. VM đọc config ở URL rỗng sẽ thu effective màu tối mới, khác giá trị trong object literal. Cột file có thể ghi cả dòng literal và override.
2. `js/difficulty.js:366–394`: localStorage `br_difficulty_v1` đúng version có thể override file `DIFFICULTY_DATA`; `Difficulty.applyGen()` dùng `data.gen` override một số khóa `CONFIG.gen`. Fresh default file và session thật không luôn giống nhau.
3. `js/level-edit.js:18–45`: localStorage `br_edits` overlay dữ liệu file; `Render.setLook(BR.LevelEdit.look())` tại render-core.js:800 áp bộ look đã gộp. Do đó `LOOK_DEFAULT` không đảm bảo là look của từng máy.
4. `js/horus.js:233–242`: SDK remote + URL overrides áp lên ads, noAdsOffer, daily, notify, rateUs, remote, `winAd.from`; `levelsOnline.on/check` có flow riêng. Giá trị manifest remoteConfig chỉ là seed, không phải bằng chứng giá Firebase hiện đang live.
5. `winAd.mult` là local-only theo `js/remote-defs.js:51`; thay multiplier cần đồng bộ nhãn ảnh `assets/win/btn-ad.png`. Không gán remote key có thể chỉnh multiplier.
6. `Save.data.diagonal` có thể override `CONFIG.diagonal` trong `js/main.js:489`; giá trị template nên là mặc định build, không phải một user cụ thể.

## Đề xuất trình bày

- Mỗi leaf giữ full key (`CONFIG.ads.interCooldown`) để duy nhất, bên dưới feature title row. Array scalar nên 1 dòng key + JSON data nếu việc tách index làm mất ý nghĩa (palette/threshold pairs); array object có thể tách từng gói theo SKU.
- Cột giá trị hiện tại = default của source snapshot có ghi mode; cột sửa mới chỉ điền thay đổi còn chờ áp (`coinsPerWin 20`, `startCoins 600`). `winAd.mult=2` đã hiện tại, có thể ghi lịch sử x3→x2 trong mô tả; không đổi hiện tại thành3 giả tạo.
- Mỗi config chưa mở tính năng vẫn cần giữ dòng (`daily.on=0`, `adSlot.count=0`) và ghi trạng thái tắt.
