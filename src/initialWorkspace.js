export const initialHomework = [
  { id: 4, subject: 'Creative play', title: 'Shapes and colours', className: 'Nesury 1', teacher: 'Ms. Grace Mensah', date: 'Today, 11:00 AM', status: 'Pending review', tone: 'yellow', comments: 1 },
  { id: 1, subject: 'Mathematics', title: 'Fractions & number lines', className: 'Basic 4', teacher: 'Mrs. Amina Bello', date: 'Today, 2:30 PM', status: 'Pending review', tone: 'coral', comments: 2 },
  { id: 2, subject: 'English', title: 'Parts of speech', className: 'Basic 5', teacher: 'Mr. Daniel Okoro', date: 'Today, 1:15 PM', status: 'Pending review', tone: 'blue', comments: 0 },
  { id: 3, subject: 'Science', title: 'The water cycle', className: 'Basic 6', teacher: 'Mrs. Lillian James', date: 'Yesterday', status: 'Approved', tone: 'mint', comments: 4 },
  { id: 5, subject: 'Integrated science', title: 'Simple machines', className: 'Basic 7', teacher: 'Mr. Kojo Asare', date: 'Yesterday', status: 'Approved', tone: 'blue', comments: 2 },
]

export const initialClasses = [
  { name: 'Nesury 1', badge: 'N1', level: 'Early years', teacher: 'Ms. Grace Mensah', color: 'yellow', count: 1 },
  { name: 'Nesury 2', badge: 'N2', level: 'Early years', teacher: 'Ms. Grace Mensah', color: 'yellow', count: 0 },
  { name: 'KG1', badge: 'KG1', level: 'Kindergarten', teacher: 'Ms. Efua Owusu', color: 'coral', count: 0 },
  { name: 'KG2', badge: 'KG2', level: 'Kindergarten', teacher: 'Ms. Efua Owusu', color: 'coral', count: 0 },
  { name: 'Basic 1', badge: 'B1', level: 'Basic school', teacher: 'Mrs. Ama Boateng', color: 'blue', count: 0 },
  { name: 'Basic 2', badge: 'B2', level: 'Basic school', teacher: 'Mrs. Ama Boateng', color: 'blue', count: 0 },
  { name: 'Basic 3', badge: 'B3', level: 'Basic school', teacher: 'Mr. Daniel Okoro', color: 'blue', count: 0 },
  { name: 'Basic 4', badge: 'B4', level: 'Basic school', teacher: 'Mrs. Amina Bello', color: 'coral', count: 1 },
  { name: 'Basic 5', badge: 'B5', level: 'Basic school', teacher: 'Mr. Daniel Okoro', color: 'coral', count: 1 },
  { name: 'Basic 6', badge: 'B6', level: 'Basic school', teacher: 'Mrs. Lillian James', color: 'mint', count: 1 },
  { name: 'Basic 7', badge: 'B7', level: 'JHS', teacher: 'Mr. Kojo Asare', color: 'blue', count: 1 },
  { name: 'Basic 8', badge: 'B8', level: 'JHS', teacher: 'Mrs. Adwoa Boateng', color: 'mint', count: 0 },
  { name: 'Basic 9', badge: 'B9', level: 'JHS', teacher: 'Mrs. Adwoa Boateng', color: 'mint', count: 0 },
]

export const initialComments = [
  { author: 'Mrs. Amina Bello', text: 'Please remember to label each answer clearly.', time: '10 min ago', teacher: true },
]

export const initialWorkspace = {
  revision: 0,
  classes: initialClasses,
  homework: initialHomework,
  comments: initialComments,
  selectedClass: 'Basic 4',
  profileImage: null,
}