# 小熊讀書室

GitHub Pages 提供登入網頁和讀書室。Firebase 專案 `yenlab-bear-study` 使用 Spark 方案，Firestore 位於台灣。個人任務、作答、學習進度和獎勵明細保存在 Firestore。

## 家庭帳號

在 Firebase Authentication 建立學生與家長的電子郵件帳號。取得 UID 後，在 Firestore 建立學生的 `members/{學生UID}` 文件，欄位 `role` 填 `student`。建立家長的 `members/{家長UID}` 文件，欄位 `role` 填 `parent`，欄位 `studentUid` 填學生的 UID。這兩個文件由 Firebase 專案管理員設定。

家長可安排英聽和一般讀書任務，並標記已發放的獎勵。學生從讀書室進入指定回次時，播放器以同一瀏覽器的 Firebase 登入狀態載入題目進度。公開英聽入口維持一般播放體驗。

網站外已完成的練習，可在家長安排頁補登回次、完成日期、3 元或 5 元獎勵與依據，存在家庭權限控管的 `historicalCompletions`。網站作答與補登獎勵逐回取較高值，合計上限 5 元。相同內容再次儲存會沿用既有紀錄。

## 格致備考計畫

「格致備考」分頁包含考試時間、13 週階段、教材、週日英文課與口說陪練指令。2026/12/04～12/06 是起點檢測，正式週表為 2026/12/07～2027/03/05。2027/03/06 場次依准考證確認，英語口說時段為 11:00～12:30，地點為圖書館。

當日與本週共用 `site/gezhi-plan.mjs` 的版本化模板。既有英聽直接出現在同一天；短版、延期、取消及新備考紀錄同步至 `students/{studentUid}/gezhiPlan`。任務紀錄鍵包含計畫版本、原訂日期及任務鍵。口說、重測、耗時等紀錄與首次成績分開，首次成績儲存一次後鎖定。週日原英文課做過口說，可在當日口說任務登記。

一般完整週綜合原排整回英聽的專注時間為週一至日 80、50、90、55、50、160、170 分鐘。每回英聽預留約 20 分鐘，週六另留 20 分鐘休息，模擬日第三節使用當日原排英聽。備考任務不列入英聽獎勵與扣款。

首次發布備考功能時，先在 `yenlab-bear-study` 部署本專案的 Firestore 規則，再發布 GitHub Pages。規則沿用原家庭身分，新增備考紀錄的存取。無資料遷移或排程批次寫入。

## 發布驗證

- 當日任務上方的待補練習列出實際台灣今天以前尚未整回完成的英聽，依原訂日期排列，保留日期、回次、進度與扣款。切換查看日期不影響待補範圍；完成必要訂正後自動移除，後續日期仍照原排程。

- GitHub Pages 網址為 [小熊讀書室](https://yenlab-code.github.io/bear-study/)。英聽播放器以同一網域的 `/bear-study/` 相對位置載入同步程式。
- GitHub Pages 從 `gh-pages` 分支的根目錄提供檔案。儲存庫的 `main` 分支維護此專案。發布前執行 `git subtree split --prefix=site --branch=gh-pages`，再依一般 Git 流程推送分支。
- Firestore 權限由此專案的 `firestore.rules` 維護。家長和學生都可以讀取分派給該學生的資料，只有學生可以增加作答，只有家長可以標記已發放。
- 原訂日期當天或提前完成首次 18 題得 3 元，當天或提前首次全對或錯題重練完成再加 2 元。同一回最多 5 元。逾期後每回每天扣 1 元，直到整回及必要重練補完成，逾期階段不補發獎勵。完成時間以連線同步成功的伺服器時間為準，系統依台灣日期自動計算，無須家長確認。
- 零用金顯示準時獎勵、逾期扣款與累積可領。已發放的舊紀錄仍會扣除，最低可領 0 元。每日扣款按日期差計算，開頁、重新整理和重複同步都不會額外增加扣款。
- 用第 1 回試跑。登入後答幾題關頁，再開啟應出現下一題。換另一個已登入的裝置確認能接續。驗證斷線補送、作答全對或有錯題兩種獎勵、教師公開模式及家長發放。

## 本機檢查

```text
node --test bear-study/tests/gezhi-plan.test.mjs bear-study/tests/progress.test.mjs bear-study/tests/rewards.test.mjs
python -B bear-study/tests/check_player_build.py tmp/bear-study-qa/english-listening-practice
```

Firestore 模擬器以 `demo-bear-study` 和埠號 `8187` 載入本專案規則後，執行 `node bear-study/tests/firestore-emulator.mjs`。測試會以合成帳號驗證帳號隔離、逐題寫入、5 元上限與發放去重。每次用新的模擬器資料執行。
