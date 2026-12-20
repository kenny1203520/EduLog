// Shared extension-owned presentation. Provider content is never registered here.
(() => {
  if (globalThis.edulogUi) return
  const catalog = {
    'ui.language': ['介面語言', 'Language'],
    'ui.settings': ['設定', 'Settings'],
    'ui.navigation': ['網站導覽', 'Site navigation'],
    'ui.integration': ['EduLog 功能', 'EduLog tools'],
    'ui.integrationPanel': ['EduLog 連線與整合', 'EduLog connection and tools'],
    'ui.closePanel': ['關閉 EduLog 整合面板', 'Close EduLog tools'],
    'ui.themeOn': ['套用清晰主題', 'Use light theme'],
    'ui.themeOff': ['使用原站主題', 'Original theme'],
    // EduLog's own pages (shared/theme.js); ui.themeOn/Off above are the teaching-site enhancement.
    'ui.colorTheme': ['色彩主題', 'Colour theme'],
    'ui.colorTheme.auto': ['跟隨系統', 'Match system'],
    'ui.colorTheme.light': ['亮色', 'Light'],
    'ui.colorTheme.dark': ['暗色', 'Dark'],
    'ui.work': ['繼續工作／工作紀錄', 'Resume / work log'],
    'ui.sourceTeaching': ['原站教學 · 工作台同步', 'Teach here · sync in workspace'],
    'flow.import': ['同步教學資料', 'Sync data'],
    'flow.importHelp': ['讀取完整歷史，集中核對例外與同步摘要。', 'Read full history, review exceptions, and confirm the sync summary.'],
    'flow.prefill': ['預填目前報告', 'Prefill report'],
    'flow.prefillHelp': ['在原站核對欄位，再由您人工送出。', 'Review fields in the source form, then submit it yourself.'],
    'flow.details': ['操作說明', 'How it works'],
    'flow.ready': ['可開始', 'Ready'],
    'flow.notReady': ['此操作未就緒', 'Operation unavailable'],
    'flow.connect': ['先完成連線', 'Connect first'],
    'flow.unavailable': ['此連線未提供這項操作，請重新檢查連線或查看診斷。', 'This connection doesn\'t provide this operation. Recheck it or view diagnostics.'],
    'work.saved': ['草稿已保存在此瀏覽器', 'Draft saved in this browser'],
    'work.unsaved': ['正在保存草稿…', 'Saving draft…'],
    'work.saving': ['正在保存草稿…', 'Saving draft…'],
    'work.saveUncertain': ['尚未確認這次保存結果。上次成功保存：{savedAt}', 'This save isn\'t confirmed. Last successful save: {savedAt}'],
    'work.ready': ['尚未開始工作', 'No work started'],
    'work.interfaceFailed': ['工作台介面發生錯誤', 'Workspace interface error'],
    'work.interfaceRetry': ['目前輸入與原批次仍保留；同步結果須依伺服器檢查點確認。請重新開啟並核對工作；若仍失敗，查看診斷中的錯誤類型與位置。', 'Your inputs and original batches are retained. Verify sync results against the server checkpoints by reopening and reviewing this work. If it fails again, view the error type and location in diagnostics.'],
    'work.retryRecovery': ['重新開啟並核對工作', 'Reopen & review'],
    'work.saveFailed': ['草稿保存失敗。上次成功保存：{savedAt}', 'Draft save failed. Last saved: {savedAt}'],
    'work.saveFailedTitle': ['草稿保存失敗', 'Draft save failed'],
    'work.saveFailedHelp': ['最新內容尚未確認保存；目前畫面仍保留內容。請重試保存，成功後才能繼續核對。同步目前已停用。', 'The latest changes aren\'t confirmed as saved. Your current screen still holds them. Retry the save before continuing review. Sync is disabled.'],
    'work.saveUncertainTitle': ['保存結果待確認', 'Save unconfirmed'],
    'work.saveUncertainHelp': ['尚未確認最新保存結果。先檢查本機保存狀態，再重試核對；同步目前已停用。', 'The latest save result is unconfirmed. Check local save status, then retry review. Sync is disabled.'],
    'work.loadingFullDraft': ['正在載入此工作的完整本機草稿…', 'Loading the full local draft…'],
    'work.fullDraftLoadFailed': ['完整草稿讀取失敗：{message}', 'Couldn\'t load the full draft: {message}'],
    'work.retrySaveContinue': ['重試保存並繼續讀取', 'Retry save & continue'],
    'work.settings': ['本次同步設定', 'Sync settings'],
    'work.settingsHelp': ['共用規則與欄位偏好；逐份報告可另外調整。', 'Shared rules and field preferences; each report can be adjusted separately.'],
    'work.continue': ['繼續未完成工作', 'Resume work'],
    'work.new': ['建立新工作', 'Start new work'],
    'work.resumeHelp': ['此來源已有未完成草稿，請選擇繼續或建立新工作。', 'There is an unfinished draft for this source. Continue it or start new work.'],
    'work.remaining': ['處理剩餘項目', 'Resolve remaining items'],
    'work.filter': ['工作狀態', 'Work status'],
    'work.all': ['全部工作', 'All work'],
    'work.resumable': ['可繼續', 'Can continue'],
    'work.attention': ['需要處理', 'Needs attention'],
    'work.done': ['已完成', 'Completed'],
    'work.local': ['本機草稿', 'Local draft'],
    'work.remote': ['EduLog 紀錄', 'EduLog record'],
    'work.merged': ['本機草稿＋EduLog 紀錄', 'Local draft + EduLog record'],
    'work.filteredEmpty': ['此篩選沒有工作紀錄。', 'No work matches this filter.'],
    'work.identity':['身份與課程','Identity and courses'],
    'work.reports':['報告例外','Report exceptions'],
    'work.reason':['依問題篩選','Filter by issue'],
    'work.allReasons':['所有原因','All reasons'],
    'work.date':['日期','Date'],
    'work.field':['欄位映射','Field mapping'],
    'work.sourceConflict':['來源矛盾','Source conflicts'],
    'work.occurrence':['課次','Session'],
    'work.overwrite':['覆寫確認','Overwrite review'],
    'work.reviewed':['已核對','Reviewed'],
    'work.reviewNotChecked':['待檢查','Not checked'],
    'work.reviewPendingDecision':['待決定','Decision needed'],
    'work.remainingIssues':['待處理問題 · {count} 項','Issues to resolve · {count}'],
    'work.reviewComplete':['已核對，待同步','Reviewed, ready to sync'],
    'work.actionSummary':['待處理 {reports} 份報告 · {issues} 個問題 · 可同步 {ready} 份','{reports} reports need review · {issues} issues · {ready} ready to sync'],
    'work.historyBind':['可綁定課次','Ready to bind to a session'],
    'work.historyOnly':['存為未排課報告','Save as unscheduled report'],
    'work.historyNeeds':['需要處理','Needs review'],
    'work.historyLinked':['已綁定','Already linked'],
    'work.historySkipped':['已略過','Skipped'],
    'work.historyUnfilled':['尚未填寫','Not yet filled'],
    'work.historyOtherAdmission':['其他報名（未納入）','Other enrollment (not included)'],
    'work.historySystemExcluded':['系統排除','Excluded automatically'],
    'work.historyAutoExcluded':['未列入同步的來源列 · {count} 份','Source rows excluded from sync · {count}'],
    'work.historyAutoExcludedHelp':['這些來源列不會送出，也不需要逐筆確認；來源內容更新後重新讀取即可重新分類。','These source rows will not be submitted and need no individual review. Reread after the source changes to classify them again.'],
    'work.historyExclusionFilter':['{label}: {count} 份','{label}: {count}'],
    'work.historyNoAutoExcluded':['沒有尚未填寫、其他報名或系統排除項目。','No unfilled, other-enrollment, or automatically excluded rows.'],
    'work.historyUnknownCategory':['報告 {key} 的來源分類「{category}」不受支援；來源資料已保留，請重新核對。','Report {key} has an unsupported source classification “{category}”. The source data is preserved; review it again.'],
    'work.historyInvalidReference':['歷史報告 {sourceId} 缺少有效報名或日期；請返回核對並重新產生摘要。','History report {sourceId} is missing a valid enrollment or date. Return to review and generate the summary again.'],
    'work.unfilledNoSync':['原站尚未保存教學內容。這筆不會送出；之後來源填寫完成，再重新讀取即可核對。','No teaching content has been saved at the source. This row will not be submitted. Reread it after the source report is filled.'],
    'work.otherAdmissionNoSync':['這筆列屬於其他報名，系統無法可靠確認學生與課程，因此未納入目前同步。','This row belongs to another enrollment. Its student and course couldn\'t be verified, so it is excluded from this sync.'],
    'work.systemExcludedNoSync':['這筆列依目前同步條件由系統排除，不會寫入 EduLog。','This row is excluded under the current sync settings and will not be written to EduLog.'],
    'work.conflictSaving':['正在保存核對決定…','Saving review decisions…'],
    'work.conflictSaved':['核對決定已保存；請更新差異後再確認同步。','Review decisions saved. Update the preview before confirming sync.'],
    'work.conflictSaveFailed':['保存失敗，選擇仍保留；請重試保存。','Save failed. Your choice is preserved; retry the save.'],
    'work.conflictConfirmed':['已保存核對決定','Review decisions saved'],
    'work.staleReviewTitle':['需要重新確認 · {reports} 份報告 · {fields} 個欄位','Review again · {reports} reports · {fields} fields'],
    'work.staleReviewRequired':['仍有報告欄位待確認','Some report fields still need review'],
    'work.staleReviewRequiredHelp':['先完成待確認欄位，再更新差異。教學資料尚未送出。','Review the listed fields and refresh the preview. No teaching data was submitted.'],
    'work.staleReviewHelp':['先辨識報告，再前往原核對區比較來源與 EduLog 現值並保存決定。確認完成後請更新差異；這裡不會直接修改同步內容。','Identify the report, then compare the source with the current EduLog value in report review and save your decision. Update the preview afterward; this summary doesn\'t change sync data.'],
    'work.staleDestination':['同步目的地：{destination}','Sync destination: {destination}'],
    'work.staleSourceStudent':['來源學生：{name}','Source student: {name}'],
    'work.staleTargetStudent':['EduLog 學生：{name}','EduLog student: {name}'],
    'work.staleSourceCourse':['來源課程：{name}','Source course: {name}'],
    'work.staleTargetCourse':['EduLog 課程：{name}','EduLog course: {name}'],
    'work.staleFields':['待確認欄位：{fields}','Fields to review: {fields}'],
    'work.staleSourceValue':['來源：{value}','Source: {value}'],
    'work.staleTargetValue':['EduLog 現值：{value}','Current EduLog value: {value}'],
    'work.stalePreviousChoice':['預覽失效前的選擇：{choice}。請重新檢視並選擇此欄位的處理方式。','Previous choice before the preview expired: {choice}. Review again and choose how to handle this field.'],
    'work.staleChooseField':['請重新選擇每個待確認欄位，再保存決定。','Choose an action for every field that needs review before saving.'],
    'work.staleOpen':['前往核對','Open report review'],
    'work.staleStartReview':['開始核對','Start review'],
    'work.staleFilter':['本輪待重新確認','Needs reconfirmation this round'],
    'work.staleSummaryProgress':['本輪有 {reports} 份報告、{fields} 個欄位待確認；另有 {other} 筆身份／報名對應待處理。','This round has {reports} reports and {fields} fields to review; {other} identity or enrollment items also need attention.'],
    'work.staleOtherItems':['另有 {count} 筆身份／報名對應待處理','{count} identity or enrollment items also need attention'],
    'work.staleOpenOther':['前往對應核對','Open identity review'],
    'work.staleBindingDetails':['課次綁定明細 · {count} 堂','Session binding details · {count} sessions'],
    'work.staleBindingEvidence':['診斷與來源識別','Diagnostics and source ID'],
    'work.staleQueueProgress':['本輪剩餘 {reports} 份報告、{fields} 個欄位待確認 · 符合搜尋 {matched} 份','{reports} reports and {fields} fields remain in this round · {matched} match the search'],
    'work.staleQueueComplete':['本輪決定已保存，尚未同步 · 符合搜尋 {matched} 份','Decisions for this round are saved but not synced · {matched} match the search'],
    'work.staleQueueEmpty':['目前搜尋沒有符合的待確認報告。','No reports needing review match this search.'],
    'work.staleClearSearch':['清除搜尋，繼續核對','Clear search and continue'],
    'work.staleSavedAwaitingPreview':['決定已保存，待更新差異。','Decision saved; update the preview before syncing.'],
    'work.staleQueueItemPending':['{count} 個欄位待確認','{count} fields to review'],
    'work.staleQueueItemSaving':['正在保存核對決定…','Saving review decisions…'],
    'work.reviewSaveChanged':['資料在保存期間已更新，選擇仍保留；請重新核對並保存。','The data changed while saving. Your choices are kept; review and save them again.'],
    'work.reviewSaveWait':['核對決定正在保存，請等待完成。','Review decisions are being saved. Wait for confirmation.'],
    'work.reviewSubmittedImmutable':['此批次已有提交檢查點，不能修改原內容；請先查看已保存結果。','This batch has a submission checkpoint and can\'t be edited. Check its saved results first.'],
    'work.reviewUnknownCheckpoint':['此批次結果尚未確認；請先核對原工作檢查點。','This batch outcome is unknown. Check the original work checkpoint first.'],
    'work.staleReportReviewRequired':['仍有報告需要核對','Reports still need review'],
    'work.staleReportReviewHelp':['請查看下方報告與原因，前往核對後再更新差異。此次未送出教學資料。','Review the reports and reasons below, then update the preview. No teaching data was submitted by this check.'],
    'work.reviewBeforePreview':['差異更新前核對','Review before updating the preview'],
    'work.reviewBlockerCount':['有 {count} 份報告阻擋差異更新','{count} reports block the preview update'],
    'work.reviewStudentMissing':['學生資訊不足','Student details unavailable'],
    'work.reviewCourseMissing':['課程資訊不足','Course details unavailable'],
    'work.reviewDateMissing':['日期資訊不足','Date unavailable'],
    'work.reviewReason.batch-missing':['找不到原批次中的報告，請重新核對工作檢查點；原批次保留。','The report wasn\'t found in the original batch. Recheck the work checkpoints; the original batch is kept.'],
    'work.reviewReason.report-missing':['目前核對清單缺少此報告，請補查相關報名資料。','This report is missing from the review list. Reload its enrollment details.'],
    'work.reviewReason.linked-unverified':['尚無法確認已綁定的歷史與課次內容一致，請核對原課次及權限。','The linked history and lesson report can\'t yet be verified as consistent. Recheck the lesson and permissions.'],
    'work.reviewReason.unresolved':['此報告尚不符合保存條件，請前往核對具體問題。','This report isn\'t ready to save. Open its review to resolve the issues.'],
    'work.reviewRecheckReport':['重新核對此份報告','Recheck this report'],
    'work.reviewOpenSource':['查看原站報名','Open source enrollment'],
    'work.reviewRechecked':['資料已重新核對，請處理問題後更新差異。','Data rechecked. Resolve the issues, then update the preview.'],
    'work.staleQueueProgressIssues':['本輪剩餘 {reports} 份報告、{fields} 個欄位待確認 · {issues} 份另有核對問題 · 符合搜尋 {matched} 份','{reports} reports and {fields} fields remain · {issues} reports have other review issues · {matched} match the search'],
    'work.staleQueueItemIssue':['仍有報告問題待核對','Report issues still need review'],
    'work.staleQueueItemSaved':['決定已保存，待更新差異','Decision saved; preview update needed'],
    'work.staleComparisons':['查看欄位差異','View field differences'],
    'work.staleOldChoiceMissing':['舊草稿未保留原選擇','The earlier choice wasn\'t saved in this draft'],
    'work.staleFieldsRemaining':['本份尚有 {count} 個欄位待確認','{count} fields in this report need review'],
    'work.staleFieldsClear':['本份沒有預覽失效欄位待確認','No stale preview fields remain in this report'],
    'work.staleCompareOccurrence':['比較對象：課次報告','Comparing with: lesson report'],
    'work.staleCompareHistory':['比較對象：既有歷史','Comparing with: saved history'],
    'work.staleCompareNew':['比較對象：尚未建立','Comparing with: no existing report'],
    'work.staleMappingMissing':['找不到對應的來源報名。','The related source enrollment couldn\'t be found.'],
    'work.staleMappingFailed':['無法開啟對應核對區，請重試。','Couldn\'t open the identity review. Retry.'],
    'work.staleNext':['下一份待確認','Next report to review'],
    'work.staleBackSummary':['返回同步摘要','Back to sync summary'],
    'work.staleEvidence':['診斷與來源證據','Diagnostics and source evidence'],
    'work.staleStudentMissing':['學生姓名未提供','Student name unavailable'],
    'work.staleCourseMissing':['課程未提供','Course unavailable'],
    'work.staleCauseUnknown':['預覽已失效，原因尚未確認。請重新核對未提交資料。','The preview is stale, but its cause couldn\'t be verified. Recheck unsubmitted work.'],
    'work.staleReasonFingerprint':['提交內容指紋與預覽不一致。','The submitted content fingerprint doesn\'t match the preview.'],
    'work.staleReasonTargetChanged':['已確認的 EduLog 目標資料版本改變。','A confirmed EduLog target version changed.'],
    'work.staleReasonOccurrenceChanged':['已確認的課次報告版本改變。','A confirmed lesson report version changed.'],
    'work.staleReasonPreviewMissing':['找不到這個批次的預覽。','The batch preview couldn\'t be found.'],
    'work.staleDateMissing':['日期未提供','Date unavailable'],
    'work.boundHistoryResume':['核對並更新原綁定課次','Review and update the originally linked lesson'],
    'work.historyOnlyAction':['存為未排課報告，不變更課次報告','Save as unscheduled report; leave the lesson report unchanged'],
    'work.historyOnlySelected':['已選擇存為未排課報告','Unscheduled report selected'],
    'work.conflictRetry':['重試保存核對結果','Retry saving review'],
    'work.merge':['混合','Merge'],
    'work.conflictMode':['處理方式','Handling'],
    'work.historyCurrent':['目前歷史內容','Current saved history'],
    'work.mergeCommon':['兩邊相同','Shared by both'],
    'work.mergeSource':['來源新增','Added by source'],
    'work.mergeTarget':['EduLog 原有','Existing in EduLog'],
    'work.mergeText':['混合後內容','Merged content'],
    'work.mergeBlankLine':['（空白行）','(blank line)'],
    'work.mergeRegenerate':['依勾選重新產生內容','Regenerate from selected lines'],
    'work.mergeRefresh':['重新整理來源與目標差異','Refresh source and target differences'],
    'work.mergeStale':['來源或 EduLog 內容已變更；原混合草稿保留，但需重新整理差異後才能套用。','Source or EduLog content changed. Your merge draft is preserved; refresh the differences before applying it.'],
    'work.mergeRegenerateConfirm':['這會以目前勾選的逐行選擇取代手動編輯內容。要繼續嗎？','This replaces manual edits with the selected lines. Continue?'],
    'work.mergeWillClear':['混合結果為空白；確認後會清除此欄位。','The merged result is empty. Confirm to clear this field.'],
    'work.mergeClearConfirm':['我確認清除此欄位','I confirm clearing this field'],
    'work.mergeClearIssue':['混合後的「{field}」會變成空白；請先確認是否清除此欄位。','The merged “{field}” will be empty. Confirm whether to clear this field.'],
    'work.boundHistoryIssue':['此歷史已綁定原課次；請核對並同步相同整理結果，無法只更新歷史。','This history is linked to its original lesson. Review and sync the same result; history can\'t be updated alone.'],
    'work.reportSaved':['已確認並保存草稿。','Confirmed and saved as a draft.'],
    'work.reportSaveFailed':['保存失敗，請重試。','Save failed. Retry.'],
    'work.batchSaving':['正在保存套用至 {count} 份報告的本次決定…','Saving this decision for {count} reports…'],
    'work.batchSaved':['已套用並保存至 {count} 份報告；僅限本次工作。','Applied and saved for {count} reports in this work only.'],
    'work.saveConflict':['工作已在其他分頁更新；目前草稿保留，請重新載入後核對。','This work changed in another tab. Your draft is preserved; reload and review it.'],
    'work.count':['顯示 {visible}／{total} 份工作紀錄','Showing {visible} of {total} work records'],
    'assistant.apply': ['套用 {count} 個欄位 · 覆寫 {overwrite} 個', 'Apply {count} fields · overwrite {overwrite}'],
    'assistant.target': ['1 · 核對目標', '1 · Review target'],
    'assistant.candidates': ['2 · 選擇報告', '2 · Choose report'],
    'assistant.fields': ['3 · 核對欄位', '3 · Review fields'],
    'assistant.result': ['4 · 套用結果 · 待人工送出', '4 · Applied · submit manually'],
    'assistant.refresh': ['重新核對', 'Recheck'],
    'assistant.collapse': ['收合助手', 'Collapse assistant'],
    'assistant.expand': ['展開 EduLog 助手', 'Open EduLog assistant'],
    'assistant.native': ['原站表單', 'Source form'],
    'assistant.tab': ['EduLog 預填', 'EduLog prefill'],
    'assistant.title': ['EduLog 報告助手', 'EduLog report assistant'],
    'assistant.connectToEnable': ['連接 EduLog 以啟用報告助手', 'Connect EduLog to use the assistant'],
    'assistant.syncClass': ['同步本班', 'Sync this class'],
    'assistant.notSynced': ['此學生尚未同步到 EduLog。同步本班後即可預填。', 'This student isn\'t synced to EduLog yet. Sync this class to prefill.'],
    'work.previewRefresh':['更新差異','Refresh differences'],
    'work.previewFailed':['差異核對失敗，可重試','Difference check failed; retry is available'],
    'work.serverPathUpgradeTitle':['伺服器需要更新','Server update required'],
    'work.previewRetry':['草稿與批次識別已保留；請重試核對，成功產生新摘要後再確認同步。','The draft and batch IDs are preserved. Retry the check, then review the refreshed summary before syncing.'],
    'work.previewRetryNotice':['差異核對失敗，草稿已保留；請重試核對，成功後再確認同步。','The difference check failed and the draft is preserved. Retry the check before syncing.'],
    'work.applyBatches':['確認並同步','Confirm and sync'],
    'work.previewBlockedRow':['已將無法核對的 {kind} {sourceId} 留在待處理；其他資料繼續檢查。','{kind} {sourceId} couldn\'t be verified and remains blocked; checking the other records.'],
    'error.importDependenciesUnavailable':['目前連線的 EduLog 尚不能安全核對跨批次報名關係。請重新檢查連線後重試；待處理資料仍保留。','The connected EduLog can\'t safely verify cross-batch enrollment references yet. Recheck the connection and retry; blocked records remain available.'],
    'error.workConflict':['工作已在其他分頁更新；目前草稿保留，請重新載入後核對。','This work changed in another tab. Your draft is preserved; reload and review it.'],
    'error.reportPagePathServerUpgrade':['伺服器尚未接受報告頁來源路徑。草稿、批次與檢查點已保留；請更新 API 並套用 migration 1000140，再重新預覽。','The server doesn\'t yet accept report-page source paths. Your draft, batches, and checkpoints are preserved. Update the API and apply migration 1000140, then preview again.'],
    'error.workDataInvalid':['工作資料格式無效；本機草稿尚未變更。','The work data is invalid. The saved draft wasn\'t changed.'],
    'error.workStorageFull':['此瀏覽器的工作儲存空間不足。請移除不需要的本機工作草稿後重試。','This browser is low on storage. Remove unneeded local work drafts and retry.'],
    'error.workDataCorrupt':['本機草稿分段無法完整還原；保留其他工作並重新讀取此班級。','The local draft is incomplete. Other work is preserved; reread this class.'],
    'error.workSaveFailed':['本機草稿保存失敗；先前保存的內容仍保留。請重試。','The local draft couldn\'t be saved. The last saved version is preserved; retry.'],
    'error.bridge.CONTEXT_INVALIDATED':['擴充套件已更新，請先保存目前內容，再重新整理分頁。','The extension was updated. Save current content, then reload the page.'],
    'error.bridge.BRIDGE_MESSAGE_TOO_LARGE':['工作資料超過背景通訊容量；目前草稿尚未確認保存。','The work exceeded the background message limit; the latest draft isn\'t confirmed saved.'],
    'error.bridge.BRIDGE_CHANNEL_CLOSED':['背景服務中斷了這次回應；請先確認草稿保存狀態再重試。','The background service closed this response. Check the draft save status before retrying.'],
    'error.bridge.BRIDGE_NO_RECEIVER':['擴充套件背景服務尚未就緒；請稍候後重試。','The extension background service isn\'t ready. Wait briefly, then retry.'],
    'error.bridge.BRIDGE_UNAVAILABLE':['擴充套件背景服務暫時無法使用；請確認草稿保存狀態後重試。','The extension background service is temporarily unavailable. Check the draft save status before retrying.'],
    'error.workOwnerMismatch':['這份工作屬於其他 EduLog 實例或使用者。','This work belongs to another EduLog instance or user.'],
    'work.savedAtUnknown':['尚無成功保存版本','no successful save'],
    'work.previewPartial':['摘要已準備。部分資料待處理；確認後只會同步可處理資料。','Summary ready. Some records need attention; confirming will sync only eligible records.'],
    'work.blockedCount':['被阻擋的來源資料：{count} 筆','Blocked source records: {count}'],
    'work.blockedSummary':['待處理來源資料：{count} 筆。確認後僅同步已核對的資料；被阻擋資料會保留在工作中。','Blocked source records: {count}. Confirming syncs only verified records; blocked records remain in this work.'],
    'work.applyEligible':['僅同步可處理資料','Sync eligible records only'],
    'work.confirmEligible':['仍有 {count} 筆來源資料無法核對。確認後只會寫入可處理批次，待處理資料會保留。要繼續嗎？','{count} source records couldn\'t be verified. Only eligible batches will be written, and blocked records will remain. Continue?'],
    'work.sourceChoice':['來源分頁 · 查看／修改','Source tab · view / change'],
    'work.skipSummary':['先前略過：內容／對應變動或待首次確認 {changed} 份、期限已到 {expired} 份、維持略過 {stable} 份','Previously skipped: {changed} changed or awaiting first confirmation, {expired} expired, {stable} remain skipped'],
    'work.skipBatchSelected':['已選取 {count} 份先前略過、需要重新確認的報告。','{count} previously skipped reports selected for confirmation.'],
    'work.skipBatchSelect':['選取先前略過報告以批次確認','Select previously skipped report for batch confirmation'],
    'work.skipBatchConfirm':['繼續略過所選報告','Continue skipping selected reports'],
    'work.skipBatchFailed':['保存失敗，所選項目仍保留；請重試。','Couldn\'t save. Your selection is preserved; try again.'],
    'work.skipReport':['略過此份紀錄','Skip this report'],
    'work.continueSkipping':['繼續略過','Continue skipping'],
    'work.cancelSkipping':['取消略過','Undo skip'],
    'work.skipSaved':['已確認略過','Skip confirmed'],
    'work.resumeReview':['恢復核對','Resume review'],
    'work.skipSaveFailed':['保存失敗，重試','Save failed; retry'],
    'work.skipChanged':['此報告先前略過，但來源內容已變動。請恢復核對，或確認繼續略過。','Previously skipped; source content changed. Resume review or confirm skipping again.'],
    'work.skipExpired':['此報告先前略過已滿 30 天。請恢復核對，或重新確認略過。','This skip decision is over 30 days old. Resume review or confirm skipping again.'],
    'work.skipContextChanged':['此報告先前略過時的目標對應已改變。請重新確認。','The target mapping changed since this report was skipped. Confirm again.'],
    'work.skipLegacy':['舊工作曾略過此報告，但沒有可比對的版本資料。請確認一次。','An older work skipped this report without a comparable version. Confirm once.'],
    'work.historyAllSource':['全部採用原站','Take all from source'],
    'work.historyAllKeep':['全部保留 EduLog','Keep all EduLog values'],
    'work.conflictHelp':['衝突預設保留 EduLog。勾選改用來源欄位後，必須重新產生差異。','Conflicts keep EduLog values by default. After selecting source values, refresh the preview.'],
    'work.import1':['讀取','Read'],'work.import2':['確認','Confirm'],'work.import3':['完成','Done'],
    'work.prefill1':['1 確認目標','1 Confirm target'],'work.prefill2':['2 選擇報告','2 Choose report'],'work.prefill3':['3 檢查欄位','3 Review fields'],'work.prefill4':['4 套用至原站','4 Apply to source'],
    'work.state.collected':['已讀取，待核對','Read; review required'],'work.state.collecting':['正在讀取','Reading…'],'work.state.reviewing':['正在核對','Reviewing…'],'work.state.previewed':['摘要待確認','Summary requires confirmation'],'work.state.applying':['正在寫入','Writing…'],'work.state.paused':['已暫停','Paused'],'work.state.failed':['需要處理','Needs attention'],'work.state.stale':['同步受阻，需重新核對','Sync blocked; recheck required'],'work.state.outcome_unknown':['寫入結果待核對','Write outcome requires verification'],'work.state.partial_complete':['部分完成','Partially complete'],'work.state.complete':['已核驗完成','Verified complete'],'work.state.pending_confirm':['待人工送出／待確認','Manual submission required'],'work.state.cancelled':['已取消剩餘工作','Remaining work cancelled'],
    'flow.importStep1':['選擇班級並讀取學生、報告與出席紀錄；進階設定可縮小日期範圍。','Pick a class and read its students, reports and attendance. Advanced settings narrow the date range.'],
    'flow.importStep2':['已自動配對的資料收成一行，只確認班級、課堂、兩邊都改過與學生對應的例外。','Automatic matches collapse into one line; confirm only class, lesson, both-changed and student exceptions.'],
    'flow.importStep3':['查看同步結果；寫入中斷可核對並續傳。','Review the sync result. Interrupted writes can be checked and resumed.'],
    'flow.prefillStep1':['在原站開啟報告，核對學生及完整上課日期。','Open a source report and verify the student and full session date.'],
    'flow.prefillStep2':['選擇報告並逐欄預覽；非空內容需確認覆寫。','Choose a report and preview each field. Confirm overwrites of existing values.'],
    'flow.prefillStep3':['預填後由老師檢查與人工送出。','After prefilling, the teacher reviews and submits the source form.'],
  }
  // Locales: zh-TW (source wording), zh-CN (converted from zh-TW unless an entry gives its own) and en.
  // The preference is 'auto' (follow the teaching site's language) or a fixed locale.
  const LOCALES = ['zh-TW', 'zh-CN', 'en']
  const HANS = new Map("並并併并來来係系個个側侧備备傳传傷伤僅仅儘尽儲储內内兩两冪幂別别刪删則则動动務务匯汇區区參参員员問问啟启喪丧單单嗎吗國国圍围圖图執执報报塊块學学實实寫写寬宽將将專专尋寻對对導导屬属師师帳帐帶带庫库強强後后徑径從从態态慶庆憑凭憶忆應应捲卷掛挂採采換换擇择擊击擋挡據据擴扩擷撷敗败數数斷断於于時时暫暂曆历會会條条業业標标樣样樹树機机檢检欄栏權权歷历歸归決决沒没況况測测準准滿满瀏浏為为無无狀状獨独現现產产畢毕畫画異异當当發发確确碼码禮礼種种稱称筆笔節节範范篩筛簡简籤签紀纪約约紋纹納纳級级細细終终組组結结絕绝絡络統统綁绑維维網网緊紧緒绪線线編编縮缩總总繼继續续義义習习聯联聽听腳脚與与舊旧薦荐藍蓝蘋苹處处號号螢萤衝冲補补裝装裡里製制複复規规視视覽览計计訊讯記记設设許许診诊註注評评詢询試试話话該该詳详認认語语誤误說说誰谁課课調调請请證证識识議议護护讀读變变費费資资較较載载輪轮輯辑輸输轉转辦办這这連连週周進进運运過过適适選选還还邊边鈕钮銷销錄录錯错鍵键鐘钟長长閉闭開开間间關关陣阵隊队階阶際际隨随隱隐離离難难電电響响頁页頂顶項项順顺須须預预頭头題题類类顯显風风餘余驗验驟骤體体麥麦點点齊齐".match(/../gu).map(pair => [...pair]))
  const PHRASES = {"帳號":"账号","帳戶":"账户","伺服器":"服务器","連線":"连接","預設":"默认","設定":"设置","檔案":"文件","螢幕":"屏幕","程式":"程序","支援":"支持","訊息":"消息","瀏覽器":"浏览器","介面":"界面","網路":"网络","視窗":"窗口","儲存":"保存","資料夾":"文件夹","登出":"退出登录"}
  function toSimplified(value) {
    let out = String(value)
    for (const [from, to] of Object.entries(PHRASES)) out = out.split(from).join(to)
    return [...out].map(ch => HANS.get(ch) || ch).join('')
  }
  const browserLocale = () => { const lang = globalThis.navigator?.language || ''; return /^en(?:-|$)/i.test(lang) ? 'en' : /^zh-(?:CN|SG|Hans)/i.test(lang) ? 'zh-CN' : 'zh-TW' }
  let preference = 'auto', sourceLocale = null
  let locale = browserLocale()
  const bindings = new Map(), listeners = new Set()
  const normalize = value => LOCALES.includes(value) ? value : 'zh-TW'
  const normalizePreference = value => value === 'auto' || LOCALES.includes(value) ? value : 'auto'
  const effective = () => preference === 'auto' ? (sourceLocale || browserLocale()) : preference
  const format = (template, params) => String(template).replace(/\{(\w+)\}/g, (_, name) => typeof params[name]==='number' ? new Intl.NumberFormat(locale).format(params[name]) : String(params[name] ?? ''))
  function t(key, params = {}) {
    const entry = catalog[key]
    const template = !entry ? key : locale === 'en' ? entry[1] : locale === 'zh-CN' ? (entry[2] ?? toSimplified(entry[0])) : entry[0]
    return format(template, params)
  }
  // Inline UI text keyed by its zh-TW wording; data passed in params is never converted.
  const phrasebook = {}
  function tx(source, params = {}) {
    const template = locale === 'en' ? (phrasebook[source]?.[0] ?? source) : locale === 'zh-CN' ? (phrasebook[source]?.[1] ?? toSimplified(source)) : source
    return format(template, params)
  }
  function text(el, key, params = {}, attr) {
    if (!el) return el
    if (!attr) el.dataset.i18n = key
    bindings.set(el, { key, params, attr }); update(el, bindings.get(el)); return el
  }
  function update(el, binding) { const value = t(binding.key, typeof binding.params === 'function' ? binding.params() : binding.params); if (binding.attr) el.setAttribute(binding.attr, value); else el.textContent = value }
  function bind(root) { for (const el of root.querySelectorAll('[data-i18n]')) text(el, el.dataset.i18n, {}, el.dataset.i18nAttr) }
  function setLocale(value) {
    if (value === 'auto' || LOCALES.includes(value)) preference = normalizePreference(value)
    apply()
  }
  function setSourceLocale(value) { sourceLocale = LOCALES.includes(value) ? value : null; apply() }
  function apply() {
    const next = normalize(effective()), changed = next !== locale; locale = next
    // Capture geometry before translated labels change wrapping. Keep the actual
    // controls, focus and selection; restore scroll after compatibility observers.
    const positions=[],collect=root=>{for(const el of root?.querySelectorAll?.('*')||[]){if(el.scrollTop||el.scrollLeft)positions.push([el,el.scrollTop,el.scrollLeft]);if(el.shadowRoot)collect(el.shadowRoot)}}
    if(changed)collect(globalThis.document)
    const pageY=globalThis.scrollY||0,pageX=globalThis.scrollX||0
    for (const [el, binding] of bindings) { if (!el.isConnected) { bindings.delete(el); continue } update(el, binding) }
    if (changed) for (const listener of listeners) listener(locale)
    if(changed&&globalThis.requestAnimationFrame)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(locale!==next)return;for(const [el,top,left] of positions)if(el.isConnected){el.scrollTop=top;el.scrollLeft=left}globalThis.scrollTo?.({top:pageY,left:pageX,behavior:'instant'})}))
  }
  async function saveLocale(value) {
    setLocale(value)
    // The worker validates both the sender and the bounded language value.
    const result = await globalThis.edulogRuntime?.send({ type: 'set-ui-preferences', language: normalizePreference(value) })
    if (result?.error) throw new Error('PREFERENCES_UNAVAILABLE')
  }
  function languageSelect(doc = document) {
    const select = doc.createElement('select'); text(select, 'ui.language', {}, 'aria-label')
    const auto = doc.createElement('option'); auto.value = 'auto'; select.append(auto)
    const autoLabel = () => { auto.textContent = `${tx('跟隨原站')}（${({ 'zh-TW': '繁體中文', 'zh-CN': '简体中文', en: 'English' })[locale]}）` }
    for (const [value, label] of [['zh-TW', '繁體中文'], ['zh-CN', '简体中文'], ['en', 'English']]) { const option = doc.createElement('option'); option.value = value; option.textContent = label; select.append(option) }
    autoLabel(); select.value = preference; select.addEventListener('change', () => void saveLocale(select.value).catch(() => {})); subscribe(() => { autoLabel(); select.value = preference }); return select
  }
  function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) }
  const styles = `:host{--ui-primary:var(--edulog-primary-bright);--ui-text:var(--edulog-text-strong);--ui-muted:var(--edulog-text-muted);--ui-border:var(--edulog-border-strong);--ui-surface:var(--edulog-surface);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ui-text)}button,input,select,textarea{font:inherit;min-height:44px}small,.hint,.muted,.note{font-size:14px}button,input,select,textarea,a,summary{scroll-margin:80px 0}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--edulog-focus-ring);outline-offset:3px}[hidden]{display:none!important}`
  globalThis.edulogUi = Object.freeze({ t, tx, text, bind, setLocale, setSourceLocale, saveLocale, subscribe, languageSelect, toSimplified, styles, get locale() { return locale }, get preference() { return preference }, get sourceLocale() { return sourceLocale }, register(entries) { Object.assign(catalog, entries) }, registerPhrases(entries) { Object.assign(phrasebook, entries) } })
  // The teaching site's language is recorded by the content script; every surface follows it when set to auto.
  globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local') return
    if (changes.edulogSourceLocale) { sourceLocale = LOCALES.includes(changes.edulogSourceLocale.newValue) ? changes.edulogSourceLocale.newValue : null }
    if (changes.edulogWorkspaceLocale?.newValue) preference = normalizePreference(changes.edulogWorkspaceLocale.newValue)
    if (changes.edulogSourceLocale || changes.edulogWorkspaceLocale) apply()
  })
  if (globalThis.chrome?.storage?.local?.get) void globalThis.chrome.storage.local.get(['edulogWorkspaceLocale', 'edulogSourceLocale']).then(data => { sourceLocale = LOCALES.includes(data.edulogSourceLocale) ? data.edulogSourceLocale : null; preference = normalizePreference(data.edulogWorkspaceLocale || 'auto'); apply() }).catch(() => {})
})()
