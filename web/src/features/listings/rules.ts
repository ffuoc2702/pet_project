/** Kiểm tra sớm để báo ngay tại ô; server vẫn kiểm tra lại toàn bộ với cùng giới hạn. */
export const length = (min: number, max: number, message: string) => ({
  validate: (value: string) => {
    const letters = [...value.trim()].length
    return (letters >= min && letters <= max) || message
  },
})

export const integer = (message: string) => ({
  validate: (value: string) => /^\d{1,8}$/.test(value.trim()) || message,
})
