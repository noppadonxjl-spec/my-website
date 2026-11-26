# เว็บ Whitelist + เปลี่ยนชื่อเล่น Discord

## 1. สร้างแอปและบอท
1. เปิด https://discord.com/developers/applications > New Application
2. หน้า OAuth2: คัดลอก Client ID และ Client Secret
3. หน้า OAuth2 > Redirects: เพิ่ม `http://localhost:3000/callback` แล้วกด Save
4. หน้า Bot: Reset Token แล้วคัดลอก Bot Token (ห้ามให้ใครเห็น)
5. เชิญบอทเข้าเซิร์ฟเวอร์ด้วยลิงก์นี้ (ใส่ Client ID ของคุณ, สิทธิ์ Manage Nicknames):
   `https://discord.com/oauth2/authorize?client_id=CLIENT_ID&scope=bot&permissions=134217728`

## 2. ตั้งค่าในเซิร์ฟเวอร์
- Server Settings > Roles: ลากยศของบอทให้ **อยู่สูงกว่า** ยศของสมาชิกที่จะเปลี่ยนชื่อ
- เปิด Developer Mode (User Settings > Advanced) แล้วคลิกขวาที่เซิร์ฟเวอร์ > Copy Server ID

## 3. รัน
1. ติดตั้ง Node.js 20.6 ขึ้นไป
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า (GUILD_ID = Server ID)
3. รัน `node --env-file=.env server.js`
4. เปิด http://localhost:3000

## 4. ตกแต่ง
- วางรูปใน `public/`: `bg.jpg` (พื้นหลัง), `logo.png` (โลโก้), `qr.png` (QR เชิญ)
- แก้ชื่อ `MY SERVER` และลิงก์ `discord.gg/YOUR_INVITE` ใน `public/index.html`

## ข้อจำกัด
- เปลี่ยนได้เฉพาะ "ชื่อเล่นในเซิร์ฟเวอร์" ไม่ใช่ username ของบัญชี
- บอทเปลี่ยนชื่อเจ้าของเซิร์ฟเวอร์ไม่ได้ ให้ทดสอบด้วยบัญชีอื่น

## เมื่อขึ้นออนไลน์จริง
ใช้ HTTPS, แก้ BASE_URL เป็นโดเมนจริง, เพิ่ม `https://โดเมน/callback` ใน Redirects
และห้ามอัปโหลดไฟล์ `.env` ขึ้น GitHub
(session เก็บในหน่วยความจำ และยังไม่บันทึกข้อมูล Whitelist ลงฐานข้อมูล)
