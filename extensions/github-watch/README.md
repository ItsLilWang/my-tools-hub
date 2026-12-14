# GitHub Watch (Chrome extension)

Bấm icon là thấy ngay tình hình repo `TT-Imex/oneflow`:

- **PRs:** PR đang mở, trạng thái test từng workflow, nút **Merge** (có bước xác nhận)
- **Actions:** workflow đang chạy (job/step hiện tại, thời gian, thanh tiến độ) + 6 run gần nhất
- **Billing:** tiền phải trả của org trong tháng, chia theo sản phẩm, xem được các tháng trước
- **Badge trên icon:** vàng = số run đang chạy, đỏ `!` = run gần nhất fail (2 phút tự check 1 lần)

## Cài đặt

1. Pull repo này về máy
2. Mở `chrome://extensions` → bật **Developer mode** (góc phải trên)
3. Bấm **Load unpacked** → chọn folder `extensions/github-watch`
4. Ghim icon lên thanh toolbar (icon mảnh ghép → ghim)

Update code: `git pull` xong vào `chrome://extensions` bấm nút reload ↻ của extension.

## Tạo token

[Fine-grained token](https://github.com/settings/personal-access-tokens/new):

- **Resource owner:** `TT-Imex` · **Repository access:** chỉ chọn `oneflow`
- **Expiration:** nên đặt hạn (vd 90 ngày)
- Repository permissions:
  - Actions → Read-only
  - Pull requests → Read-only
  - Contents → Read and write _(cho nút Merge)_
- Organization permissions:
  - Administration → Read-only _(cho Billing)_

Mở popup → bấm ⚙ → dán token → **Lưu & kiểm tra**.

Token chỉ lưu trong `chrome.storage.local` của máy đó, chỉ gửi tới `api.github.com`. Không commit token vào repo.

## File

| File | Làm gì |
|---|---|
| `manifest.json` | Khai báo extension (MV3) |
| `api.js` | Gọi GitHub API: runs, PRs, merge, billing, badge |
| `background.js` | Chạy ngầm, 2 phút cập nhật badge 1 lần |
| `popup.html/css/js` | Giao diện popup (Dark Neumorphism) |
| `vendor/fontawesome` | Font Awesome 6.7.2 đóng gói sẵn (extension không load CDN) |
