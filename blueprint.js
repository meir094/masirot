// מבנה המערכת. הפורמט המלא: library/blueprint-format.md
window.BLUEPRINT = {
  id: 'masirot-meir',
  name: 'מסירות · מסלול היום',
  purpose: 'כל הכתובות של היום במקום אחד: מסלול על מפה, חיוג, וואטסאפ ו-Waze בלחיצה, וזיכרון של בניינים עם קודי כניסה.',
  owner: 'מאיר',
  style: 'bold-dark',
  styleOptions: ['bold-dark', 'clean-pro', 'soft-air'],
  styleAccents: { 'clean-pro': '#1F6FEB', 'bold-dark': '#FFB800', 'soft-air': '#5B5BD6' },
  brand: { accent: '', logo: '' },
  cover: '',

  roles: [
    { id: 'owner', label: 'מאיר, המוסר', can: 'רואה ועורך הכל. האפליקציה אישית ולא משותפת' }
  ],

  tables: [
    {
      id: 'deliveries', label: 'מסירות', item: 'מסירה', icon: 'file',
      title: 'address', subtitle: 'name', status: 'status', date: 'day', money: 'price',
      board: true,
      fields: [
        { id: 'address', label: 'כתובת (רחוב ומספר)', type: 'text', required: true },
        { id: 'apt', label: 'דירה', type: 'text' },
        { id: 'city', label: 'עיר', type: 'text', required: true },
        { id: 'name', label: 'שם הנמען', type: 'text' },
        { id: 'phone', label: 'טלפון', type: 'phone' },
        { id: 'status', label: 'סטטוס', type: 'status', options: [
          { v: 'לביצוע', color: 'red' },
          { v: 'לחזור אחר כך', color: 'yellow' },
          { v: 'בוצע', color: 'green', done: true },
          { v: 'לא נמסר', color: 'gray', done: true }
        ] },
        { id: 'day', label: 'יום עבודה', type: 'date' },
        { id: 'caseNo', label: 'מספר תיק', type: 'text' },
        { id: 'price', label: 'סכום למסירה', type: 'money' },
        { id: 'notes', label: 'הערה', type: 'longtext' }
      ]
    },
    {
      id: 'buildings', label: 'בניינים', item: 'בניין', icon: 'home',
      title: 'address', subtitle: 'code',
      fields: [
        { id: 'address', label: 'כתובת הבניין (רחוב ומספר)', type: 'text', required: true },
        { id: 'city', label: 'עיר', type: 'text', required: true },
        { id: 'code', label: 'קוד כניסה', type: 'text' },
        { id: 'notes', label: 'הערה (קומה, מעלית, איך נכנסים)', type: 'longtext' },
        { id: 'neighbors', label: 'שמות משפחה של שכנים', type: 'text' },
        { id: 'lat', label: 'קו רוחב (נקבע מהמפה)', type: 'number' },
        { id: 'lng', label: 'קו אורך (נקבע מהמפה)', type: 'number' }
      ]
    }
  ],

  // מסכים מיוחדים שנבנים ב-custom.js ומופיעים בניווט
  extraNav: [
    { view: 'route', label: 'מסלול', icon: 'map' },
    { view: 'import', label: 'קליטה', icon: 'camera' }
  ],
  specialScreens: [
    { label: 'מסלול', icon: 'map', text: 'בתחילת היום בוחרים נקודת התחלה וסיום. האפליקציה מסדרת את הכתובות בסדר הכי קצר על מפה, ואפשר לשנות ידנית. לכל כתובת: חיוג, וואטסאפ ו-Waze בלחיצה, וכפתורים "בוצע" ו"לחזור אחר כך".' },
    { label: 'קליטה', icon: 'camera', text: 'מדביקים כאן את רשימת הכתובות שקראתי מהצילומים. האפליקציה מציגה אותה לבדיקה, ובמיוחד את הטלפונים, לפני שהיא נכנסת למסלול.' },
    { label: 'תיקון מיקום ובניין', icon: 'home', text: 'אם הנעץ במפה לא במקום, מזיזים אותו והוא נשמר שם לתמיד. מוסיפים קוד כניסה והערה, והם מופיעים בכל פעם שכתובת באותו בניין חוזרת.' }
  ],

  dashboard: {
    kpis: [
      { label: 'נותרו לביצוע', table: 'deliveries', count: { status: 'לביצוע' } },
      { label: 'בוצעו היום', table: 'deliveries', period: 'today', where: { status: 'בוצע' } },
      { label: 'בוצעו החודש', table: 'deliveries', period: 'month', where: { status: 'בוצע' } },
      { label: 'הכנסה היום', table: 'deliveries', period: 'today', where: { status: 'בוצע' }, sum: 'price' },
      { label: 'הכנסה החודש', table: 'deliveries', period: 'month', where: { status: 'בוצע' }, sum: 'price' }
    ],
    focus: { table: 'deliveries', where: { status: 'לביצוע' }, label: 'מחכות למסירה' }
  },

  automations: [
    { label: 'סידור מסלול אוטומטי בסדר הכי קצר', status: 'פעיל' },
    { label: 'קוד כניסה ומיקום מתוקן של בניין חוזרים לבד בכל כתובת חוזרת', status: 'פעיל' },
    { label: 'ייצוא לאקסל של המסירות והספירה', status: 'פעיל' },
    { label: 'חישוב הכנסות לפי סכום למסירה (הסכום נקבע בלשונית "קליטה")', status: 'פעיל' },
    { label: 'קריאה אוטומטית של הצילום בתוך האפליקציה', status: 'בהמשך' }
  ],

  publicForms: [],

  samples: {
    deliveries: [
      { id: 'd1', address: 'הרצל 12', apt: '4', city: 'נתניה', name: 'דנה לוי', phone: '050-1234567', status: 'לביצוע', day: 'today', caseNo: '100/1', price: '' },
      { id: 'd2', address: 'ויצמן 40', apt: '12', city: 'נתניה', name: 'יוסי כהן', phone: '052-7654321', status: 'לביצוע', day: 'today', caseNo: '100/2', price: '' },
      { id: 'd3', address: 'סמילנסקי 7', apt: '2', city: 'נתניה', name: 'רחל מזרחי', phone: '054-1112233', status: 'לחזור אחר כך', day: 'today', caseNo: '100/3', price: '', notes: 'לא היה בבית, לחזור אחרי 18:00' },
      { id: 'd4', address: 'בן גוריון 25', apt: '9', city: 'נתניה', name: 'אבי ברק', phone: '053-4445566', status: 'לביצוע', day: 'today', caseNo: '100/4', price: '' },
      { id: 'd5', address: 'שמואל הנציב 3', apt: '1', city: 'נתניה', name: 'מיכל פרץ', phone: '058-9998877', status: 'בוצע', day: 'today', caseNo: '100/5', price: '' },
      { id: 'd6', address: 'הנשיא 18', apt: '6', city: 'נתניה', name: 'עומר שמעוני', phone: '050-3332211', status: 'בוצע', day: 'today', caseNo: '100/6', price: '' }
    ],
    buildings: [
      { id: 'b1', address: 'ויצמן 40', city: 'נתניה', code: '1234', notes: 'הכניסה מהחצר האחורית, קומה 3 בלי מעלית' },
      { id: 'b2', address: 'סמילנסקי 7', city: 'נתניה', code: '', notes: 'אינטרקום ליד הדלת, לחצן שני משמאל' }
    ]
  }
};
