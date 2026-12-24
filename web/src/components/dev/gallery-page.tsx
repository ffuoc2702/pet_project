import { Ban, CalendarCheck, List, Map, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ActionDock } from '../action-dock'
import { ChoiceGroup, ViewSwitch } from '../choice'
import { ConfirmAction } from '../confirm-action'
import { ContactPanel } from '../contact-panel'
import { DataTable } from '../data-table'
import { FilterDrawer } from '../filter-drawer'
import { Field, FormError } from '../form'
import { Slots } from '../jersey'
import { LevelRange } from '../level-range'
import { DropPin, MapCluster, MapPin } from '../map-pin'
import { MoreFields } from '../more-fields'
import { Notice } from '../notice'
import { NotificationItem } from '../notification-item'
import { PageHeader } from '../page-header'
import { PlayerCard } from '../player'
import { EmptyState, ErrorState, ListSkeleton } from '../states'
import { ListingStatus, RequestStatus } from '../status'
import { StatusTimeline } from '../status-timeline'
import { ShareButton } from '../share-button'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import { Input } from '../ui/input'
import { Switch } from '../ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'

const wait = () => new Promise((resolve) => setTimeout(resolve, 600))
const listingStatuses = ['open', 'matched', 'confirmed', 'completed', 'cancelled', 'expired']
const requestStatuses = ['pending', 'accepted', 'rejected', 'withdrawn', 'cancelled', 'expired']
const levels = ['Mới chơi', 'Trung bình yếu', 'Trung bình', 'Trung bình khá', 'Khá trở lên']
const users = [
  { id: '1', name: 'Nguyễn Thị Ánh Tuyết', email: 'anhtuyet@example.com', role: 'Người chơi', games: 12 },
  {
    id: '2',
    name: 'Phạm Quốc Bảo',
    email: 'ten.email.kha.dai.de.thu@example.com',
    role: 'Quản trị',
    games: 148,
  },
]

/** Xem mọi component dùng chung ở mọi trạng thái. Chỉ có trong môi trường dev. */
export function GalleryPage() {
  const [sport, setSport] = useState<string | undefined>('football')
  const [level, setLevel] = useState<number>()
  const [view, setView] = useState('list')
  const [pin, setPin] = useState(1)

  const sports = (
    <ChoiceGroup
      showLabel
      label="Môn"
      value={sport}
      options={[
        { value: 'football', label: 'Bóng đá' },
        { value: 'badminton', label: 'Cầu lông' },
        { value: 'pickleball', label: 'Pickleball' },
      ]}
      onChange={setSport}
    />
  )
  const levelChoice = (
    <ChoiceGroup
      showLabel
      label="Trình độ"
      value={level}
      options={levels.map((label, index) => ({ value: index + 1, label }))}
      onChange={setLevel}
    />
  )

  return (
    <div className="gutter">
      <title>Component · Matching Sports</title>
      <PageHeader
        title="Component dùng chung"
        intro="Trang xem trước cho người phát triển, không có trong bản phát hành."
        back={{ to: '/', label: 'Tìm kèo' }}
        action={<Button>Nút chính</Button>}
      />

      <Part title="Biển và chữ">
        <div className="sign px-8 py-10">
          <p className="sign-title text-5xl sm:text-6xl">Giữ chỗ ở Hà Nội</p>
          <p className="mt-3 text-lg">Ế Ộ Ẵ Ữ Ỷ Ặ: dấu không được dính vào dòng trên.</p>
        </div>
      </Part>

      <Part title="Nút">
        <div className="flex flex-wrap gap-3">
          <Button>Xin vào kèo</Button>
          <Button variant="sun">Tạo kèo</Button>
          <Button variant="outline">Quay lại</Button>
          <Button variant="secondary">Phụ</Button>
          <Button variant="ghost">Nhẹ</Button>
          <Button variant="destructive">Hủy kèo</Button>
          <Button disabled>Đang khóa</Button>
          <ShareButton title="Thiếu 2 người đá sân 5" text="Thiếu 2 người đá sân 5" url={location.href} />
        </div>
      </Part>

      <Part title="Trạng thái kèo và yêu cầu">
        <div className="flex flex-wrap gap-2">
          {listingStatuses.map((status) => (
            <ListingStatus key={status} status={status} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {requestStatuses.map((status) => (
            <RequestStatus key={status} status={status} />
          ))}
        </div>
        <div className="mt-5 space-y-2">
          <Slots accepted={2} slots={4} />
          <Slots accepted={3} slots={3} />
          <Slots accepted={3} slots={4} closed />
        </div>
      </Part>

      <Part title="Diễn biến kèo">
        <div className="grid gap-8 sm:grid-cols-3">
          <StatusTimeline status="matched" note="Xác nhận trước 19:00, thứ Bảy" />
          <StatusTimeline status="completed" />
          <StatusTimeline status="cancelled" note="Sân ngập do mưa lớn từ chiều." />
        </div>
      </Part>

      <Part title="Lựa chọn và bộ lọc">
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <FilterDrawer
              activeCount={(sport ? 1 : 0) + (level ? 1 : 0)}
              resultLabel="Xem 12 kèo"
              onReset={() => {
                setSport(undefined)
                setLevel(undefined)
              }}
            >
              {sports}
              {levelChoice}
            </FilterDrawer>
            <ViewSwitch
              label="Cách xem"
              value={view}
              options={[
                { value: 'list', label: 'Danh sách', icon: List },
                { value: 'map', label: 'Bản đồ', icon: Map },
              ]}
              onChange={setView}
            />
          </div>
          {sports}
          <p className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="flex items-end gap-2">
              <LevelRange min={1} max={5} /> Mọi trình độ
            </span>
            <span className="flex items-end gap-2">
              <LevelRange min={2} max={3} /> Trung bình yếu đến trung bình
            </span>
          </p>
        </div>
      </Part>

      <Part title="Form">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Tên sân" hint="Bạn sửa được sau khi chọn trên bản đồ.">
            {(control) => <Input {...control} placeholder="Sân Tao Đàn" />}
          </Field>
          <Field label="Tiêu đề" error="Tiêu đề cần từ 5 đến 80 ký tự.">
            {(control) => <Input {...control} defaultValue="Kèo" />}
          </Field>
          <label className="flex min-h-11 items-center gap-3">
            <Checkbox defaultChecked /> Gửi cả email
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <Switch defaultChecked /> Đang theo dõi
          </label>
          <MoreFields title="Chi tiết thêm" summary="Phí nữ, giới tính, loại cầu, đã đặt sân">
            <Field label="Loại cầu">{(control) => <Input {...control} placeholder="Hải Yến S70" />}</Field>
          </MoreFields>
          <FormError message="Email hoặc mật khẩu chưa đúng." />
        </div>
      </Part>

      <Part title="Thẻ">
        <Tabs defaultValue="joined">
          <TabsList>
            <TabsTrigger value="joined">Tham gia</TabsTrigger>
            <TabsTrigger value="hosting">Tôi tổ chức</TabsTrigger>
          </TabsList>
          <TabsContent value="joined">Kèo đã xin vào.</TabsContent>
          <TabsContent value="hosting">Kèo đã tạo.</TabsContent>
        </Tabs>
      </Part>

      <Part title="Ghim bản đồ">
        <div className="flex flex-wrap items-end gap-6 rounded-lg bg-secondary p-8">
          {['18:00', '19:30', '20:00'].map((time, index) => (
            <MapPin
              key={time}
              time={time}
              label={`${time}, Sân Tao Đàn`}
              selected={pin === index}
              full={index === 2}
              onClick={() => setPin(index)}
            />
          ))}
          <MapCluster count={4} />
          <MapCluster count={28} />
          <MapCluster count={140} />
          <DropPin />
        </div>
      </Part>

      <Part title="Người chơi">
        <ul className="divide-y">
          <PlayerCard as="li" name="Nguyễn Thị Ánh Tuyết" role="Chủ kèo" detail="Bóng đá · Trung bình khá" />
          <PlayerCard as="li" name="Quốc Bảo" detail="Mình đá hậu vệ, có mặt trước 10 phút.">
            <Button variant="outline">Từ chối</Button>
            <Button>Nhận</Button>
          </PlayerCard>
          <PlayerCard as="li" name="An" detail="Trung bình">
            <RequestStatus status="accepted" label="Đã nhận" />
          </PlayerCard>
        </ul>
      </Part>

      <Part title="Thông báo">
        <ul className="divide-y">
          <NotificationItem
            icon={UserPlus}
            title="Quốc Bảo xin vào kèo Thiếu 2 người đá sân 5"
            body="Mình đá hậu vệ, có mặt trước 10 phút."
            time="5 phút trước"
            unread
          />
          <NotificationItem
            icon={Ban}
            title="Kèo Cầu lông đôi tối thứ Sáu đã bị hủy"
            body="Lý do: sân ngập do mưa lớn."
            time="2 giờ trước"
            unread
            urgent
          />
          <NotificationItem
            icon={CalendarCheck}
            title="Trận Bóng rổ 3x3 đã được xác nhận"
            time="Hôm qua"
            unread={false}
            to="/"
          />
        </ul>
      </Part>

      <Part title="Lời nhắc và liên hệ">
        <div className="grid gap-4 sm:grid-cols-2">
          <Notice title="Đang chờ chủ kèo duyệt">Bạn sẽ nhận thông báo khi có kết quả.</Notice>
          <Notice tone="success" title="Trận đã được xác nhận">
            Liên hệ của chủ kèo đã mở.
          </Notice>
          <Notice
            tone="warning"
            title="An vừa báo không tới được"
            action={<Button variant="outline">Xem đội hình</Button>}
          >
            Lý do: kẹt việc ở công ty.
          </Notice>
          <ContactPanel />
          <ContactPanel contact="Zalo 0900 555 999" name="chủ kèo" />
        </div>
      </Part>

      <Part title="Hỏi lại">
        <div className="flex flex-wrap gap-3">
          <ConfirmAction
            trigger={<Button>Xác nhận với 3 người hiện có…</Button>}
            title="Xác nhận với 3 người?"
            description="Kèo ngừng nhận người. 2 yêu cầu đang chờ sẽ được đóng."
            confirmLabel="Xác nhận trận"
            onConfirm={wait}
          />
          <ConfirmAction
            trigger={
              <Button variant="outline" className="text-destructive">
                Hủy kèo…
              </Button>
            }
            title="Hủy kèo này?"
            description="Mọi người trong kèo được báo ngay và kèo không mở lại được."
            confirmLabel="Hủy kèo"
            destructive
            reason={{ label: 'Lý do hủy', placeholder: 'Sân báo bận…' }}
            onConfirm={async (reason) => {
              await wait()
              toast.success(`Đã hủy: ${reason}`)
            }}
          />
        </div>
      </Part>

      <Part title="Bảng quản trị">
        <DataTable
          caption="Người dùng"
          rows={users}
          rowKey={(user) => user.id}
          columns={[
            { key: 'name', header: 'Tên', primary: true, cell: (user) => user.name },
            { key: 'email', header: 'Email', cell: (user) => user.email },
            { key: 'role', header: 'Vai trò', cell: (user) => user.role },
            { key: 'games', header: 'Số kèo', align: 'right', cell: (user) => user.games },
            {
              key: 'actions',
              header: 'Thao tác',
              actions: true,
              cell: () => <Button variant="outline">Khóa tài khoản</Button>,
            },
          ]}
        />
      </Part>

      <Part title="Tải, rỗng, lỗi">
        <div className="grid gap-6 lg:grid-cols-2">
          <ListSkeleton rows={3} />
          <ErrorState error={null} retry={() => undefined} />
          <EmptyState title="Chưa có kèo nào khớp" action={<Button>Theo dõi bộ lọc này</Button>}>
            Bật theo dõi để được báo ngay khi có kèo mới.
          </EmptyState>
        </div>
      </Part>

      <ActionDock className="lg:mt-6">
        <Button variant="outline">Quay lại</Button>
        <Button className="flex-1 lg:flex-none">Tiếp tục</Button>
      </ActionDock>
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-8">
      <h2 className="display mb-5 border-b-2 border-foreground pb-2 text-2xl">{title}</h2>
      {children}
    </section>
  )
}
