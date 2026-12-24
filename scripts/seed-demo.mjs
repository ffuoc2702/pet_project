// Tạo dữ liệu mẫu qua API thật; mã xác minh đọc từ Mailpit. Chỉ dùng khi phát triển.
// Chạy: node scripts/seed-demo.mjs. Mọi tài khoản dùng mật khẩu bên dưới.
const API = process.env.API_URL ?? 'http://127.0.0.1:8080/api'
const MAIL = 'http://127.0.0.1:8025/api/v1'
const PASSWORD = 'mat-khau-demo'

async function call(path, body, token) {
  const response = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    return call(path, body, token)
  }
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  if (!response.ok) throw Object.assign(new Error(`${path}: ${text}`), { code: data?.code })
  return data
}

// Mailpit có thể còn thư của lần chạy trước, nên chỉ nhận thư tới sau `since`.
async function codeFor(email, since) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const query = encodeURIComponent(`to:${email}`)
    const { messages } = await (await fetch(`${MAIL}/search?query=${query}`)).json()
    const latest = messages.find((message) => new Date(message.Created) >= since)
    if (latest) {
      const { Text } = await (await fetch(`${MAIL}/message/${latest.ID}`)).json()
      return Text.match(/\b\d{6}\b/)[0]
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`Không thấy email gửi tới ${email}`)
}

async function account(name, email) {
  const login = async () => (await call('/auth/login', { email, password: PASSWORD })).accessToken
  const since = new Date()
  try {
    await call('/auth/register', { displayName: name, email, password: PASSWORD })
  } catch (error) {
    if (error.code !== 'EMAIL_TAKEN') throw error
  }
  try {
    return await login()
  } catch (error) {
    // Chỉ xảy ra khi REQUIRE_EMAIL_VERIFICATION bật.
    if (error.code !== 'EMAIL_NOT_VERIFIED') throw error
    const code = await codeFor(email, since)
    return (await call('/auth/verify-email', { email, code, password: PASSWORD })).accessToken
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
// players được nhận trừ người cuối; confirm: chốt trận với số người đã nhận.
const games = [
  { host: 0, formatCode: 'football-5', title: 'Thiếu 3 người đá sân 5, đội vui là chính', at: at(1, '19:30'), minutes: 90, level: [1, 2], slots: 3, fee: 70000,
    place: ['Sân Tao Đàn', 'Bến Thành', HCM, 10.7752, 106.6948], players: [1, 2], extra: { gender: 'male', courtBooked: true } },
  { host: 1, formatCode: 'badminton-doubles', title: 'Cầu lông đôi nam nữ sau giờ làm', at: at(1, '18:00'), minutes: 120, level: [2, 4], slots: 2, fee: 70000,
    place: ['Nhà thi đấu Phú Thọ', 'Phú Thọ', HCM, 10.7694, 106.6575], players: [4], extra: { feeFemaleVnd: 50000, ballNote: 'Cầu Hải Yến S70', courtBooked: true } },
  { host: 2, formatCode: 'pickleball-doubles', title: 'Pickleball cho người mới, có vợt cho mượn', at: at(2, '06:30'), minutes: 90, level: [1, 1], slots: 4, fee: 0,
    place: ['Sân Thảo Điền', 'An Khánh', HCM, 10.8031, 106.7356], players: [3, 5, 0] },
  { host: 3, formatCode: 'football-7', title: 'Giao hữu sân 7, cần thủ môn và hai hậu vệ', at: at(2, '17:00'), minutes: 90, level: [3, 5], slots: 3, fee: 80000,
    place: ['Sân Mỹ Đình 2', 'Từ Liêm', 'Hà Nội', 21.0205, 105.7639], players: [], extra: { feeType: 'split' } },
  { host: 4, formatCode: 'basketball-3', title: 'Bóng rổ 3x3 chiều cuối tuần', at: at(3, '16:00'), minutes: 60, level: [1, 5], slots: 5, fee: 30000,
    place: ['Sân Hồ Xuân Hương', 'Xuân Hòa', HCM, 10.7788, 106.6879], players: [2] },
  { host: 5, formatCode: 'tennis-singles', title: 'Tìm bạn đánh tennis đơn đều tay', at: at(4, '05:45'), minutes: 60, level: [4, 5], slots: 1, fee: 120000,
    place: ['Sân Lan Anh', 'Hòa Hưng', HCM, 10.7796, 106.6743], players: [], extra: { ballNote: 'Bóng mới' } },
  { host: 0, formatCode: 'volleyball-6', title: 'Bóng chuyền nữ sáng cuối tuần', at: at(5, '08:00'), minutes: 120, level: [1, 3], slots: 8, fee: 25000,
    place: ['Nhà văn hóa Thanh Niên', 'Hải Châu', 'Đà Nẵng', 16.0678, 108.2208], players: [3, 4], extra: { gender: 'female' } },
  { host: 1, formatCode: 'badminton-doubles', title: 'Cầu lông tối, đã chốt đội hình', at: at(1, '20:00'), minutes: 120, level: [3, 4], slots: 3, fee: 60000,
    place: ['Sân cầu lông Kỳ Hòa', 'Hòa Hưng', HCM, 10.7757, 106.6697], players: [0, 2, 5], confirm: true },
]
for (const game of games) {
  const host = tokens[game.host]
  const [venueName, district, city, latitude, longitude] = game.place
  const { id } = await call('/listings', {
    formatCode: game.formatCode, title: game.title, startsAt: game.at, durationMinutes: game.minutes,
    levelMin: game.level[0], levelMax: game.level[1], slots: game.slots, feeVnd: game.fee,
    venueName, district, city, latitude, longitude, contact: 'Zalo 0900 555 010',
    note: 'Có mặt trước 10 phút để khởi động.\nSân có chỗ gửi xe máy.',
    ...game.extra,
  }, host)
  for (const player of game.players) await call(`/listings/${id}/requests`, { message: 'Cho mình tham gia với nhé.' }, tokens[player])
  const requests = await (await fetch(`${API}/listings/${id}/requests`, { headers: { Authorization: `Bearer ${host}` } })).json()
  for (const request of requests.slice(0, -1)) await call(`/listings/${id}/requests/${request.id}/accept`, {}, host)
  if (game.confirm) await call(`/listings/${id}/confirm`, { closeRemaining: true }, host)
}
console.log(`Đã tạo ${games.length} kèo. Đăng nhập: demo1@example.com / ${PASSWORD}`)
