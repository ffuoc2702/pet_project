// Tạo dữ liệu mẫu qua API thật; mã xác minh đọc từ Mailpit. Chỉ dùng khi phát triển.
// Chạy: node scripts/seed-demo.mjs. Mọi tài khoản dùng mật khẩu bên dưới.
const API = 'http://127.0.0.1:8080/api'
const MAIL = 'http://127.0.0.1:8025/api/v1'
const PASSWORD = 'mat-khau-demo'

async function call(path, body, token) {
  const response = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  if (!response.ok) throw Object.assign(new Error(`${path}: ${text}`), { code: data?.code })
  return data
}

async function codeFor(email) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const query = encodeURIComponent(`to:${email}`)
    const { messages } = await (await fetch(`${MAIL}/search?query=${query}`)).json()
    if (messages.length > 0) {
      const { Text } = await (await fetch(`${MAIL}/message/${messages[0].ID}`)).json()
      return Text.match(/\b\d{6}\b/)[0]
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`Không thấy email gửi tới ${email}`)
}

async function account(name, email) {
  try {
    await call('/auth/register', { displayName: name, email, password: PASSWORD })
    return (await call('/auth/verify-email', { email, code: await codeFor(email) })).accessToken
  } catch (error) {
    if (error.code !== 'EMAIL_TAKEN') throw error
    return (await call('/auth/login', { email, password: PASSWORD })).accessToken
  }
}

function at(days, time) {
  const [hours, minutes] = time.split(':').map(Number)
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

const people = ['Minh Anh', 'Quốc Bảo', 'Thảo Vy', 'Đức Huy', 'Ngọc Lan', 'Gia Khánh']
const tokens = []
for (const [index, name] of people.entries()) tokens.push(await account(name, `demo${index + 1}@example.com`))

const HCM = 'TP. Hồ Chí Minh'
const games = [
  [0, 'football-5', 'Thiếu 3 người đá sân 5, đội vui là chính', 1, '19:30', 90, 1, 2, 3, 70000, 'Sân Tao Đàn', 'Quận 1', HCM, [1, 2]],
  [1, 'badminton-doubles', 'Cầu lông đôi nam nữ sau giờ làm', 1, '18:00', 120, 2, 3, 2, 55000, 'Nhà thi đấu Phú Thọ', 'Quận 11', HCM, [4]],
  [2, 'pickleball-doubles', 'Pickleball cho người mới, có vợt cho mượn', 2, '06:30', 90, 1, 1, 4, 0, 'Sân Thảo Điền', 'Thủ Đức', HCM, [3, 5, 0]],
  [3, 'football-7', 'Giao hữu sân 7, cần thủ môn và hai hậu vệ', 2, '17:00', 90, 2, 3, 3, 80000, 'Sân Mỹ Đình 2', 'Nam Từ Liêm', 'Hà Nội', []],
  [4, 'basketball-3', 'Bóng rổ 3x3 chiều Chủ nhật', 3, '16:00', 60, 1, 3, 5, 30000, 'Sân Hồ Xuân Hương', 'Quận 3', HCM, [2]],
  [5, 'tennis-singles', 'Tìm bạn đánh tennis đơn đều tay', 4, '05:45', 60, 3, 3, 1, 120000, 'Sân Lan Anh', 'Quận 10', HCM, []],
  [0, 'volleyball-6', 'Bóng chuyền hơi cuối tuần', 5, '08:00', 120, 1, 3, 8, 25000, 'Nhà văn hóa Thanh Niên', 'Hải Châu', 'Đà Nẵng', [3, 4]],
]
for (const [host, formatCode, title, day, time, durationMinutes, levelMin, levelMax, slots, feeVnd, venueName, district, city, players] of games) {
  const { id } = await call('/listings', {
    formatCode, title, startsAt: at(day, time), durationMinutes, levelMin, levelMax, slots, feeVnd,
    venueName, district, city, contact: 'Zalo 0900 555 010',
    note: 'Có mặt trước 10 phút để khởi động.\nSân có chỗ gửi xe máy.',
  }, tokens[host])
  for (const player of players) await call(`/listings/${id}/requests`, { message: 'Cho mình tham gia với nhé.' }, tokens[player])
  const requests = await (await fetch(`${API}/listings/${id}/requests`, { headers: { Authorization: `Bearer ${tokens[host]}` } })).json()
  for (const request of requests.slice(0, Math.max(requests.length - 1, 0))) await call(`/listings/${id}/requests/${request.id}/accept`, {}, tokens[host])
}
console.log(`Đã tạo ${games.length} kèo. Đăng nhập: demo1@example.com / ${PASSWORD}`)
