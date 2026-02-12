
import React, { useState, useMemo } from 'react';
import { format, addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, parseISO, isSameMonth } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Plus, Clock, Users, Pencil, Trash2, DoorOpen, Filter, AlertTriangle, Save, Calendar as CalendarIcon } from 'lucide-react';
import { Appointment, Therapist, Treatment, ScheduleItem, GroupedAppointmentBlock, User } from '../types';
import { Modal } from './ui/Modal';

interface ScheduleViewProps {
  currentUser: User;
  therapists: Therapist[];
  treatments: Treatment[];
  appointments: Appointment[];
  onSave: (appointments: Appointment[], logInfo?: { action: string, details: string }) => void;
}

const CLINIC_ROOMS = ['二診', '3-1', '3-2', '3-3', 'rTMS室'];

export const ScheduleView: React.FC<ScheduleViewProps> = ({ currentUser, therapists, treatments, appointments, onSave }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  
  const initialFilter = (currentUser.role === 'Therapist' && currentUser.linkedTherapistId) 
    ? currentUser.linkedTherapistId 
    : 'all';
  const [filterTherapistId, setFilterTherapistId] = useState<string>(initialFilter);
  const canEdit = currentUser.role !== 'Therapist';

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [conflictData, setConflictData] = useState<any>(null);

  const [newAppt, setNewAppt] = useState({
    patientName: '',
    therapistId: '',
    treatmentId: '',
    time: '09:00',
    date: format(new Date(), 'yyyy-MM-dd'),
    room: '3-1',
    customPrice: 0,
    customWage: 0,
    notes: ''
  });

  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);

  const getTherapist = (id: string) => therapists.find(t => t.id === id);
  const getTreatment = (id: string) => treatments.find(t => t.id === id);

  const displayAppointments = useMemo(() => {
    if (filterTherapistId === 'all') return appointments;
    return appointments.filter(a => a.therapistId === filterTherapistId);
  }, [appointments, filterTherapistId]);

  const selectedTherapist = useMemo(() => therapists.find(t => t.id === newAppt.therapistId), [newAppt.therapistId, therapists]);
  const filteredTreatments = useMemo(() => selectedTherapist ? treatments.filter(t => t.category === selectedTherapist.category) : [], [selectedTherapist, treatments]);

  const editingTherapist = useMemo(() => therapists.find(t => t.id === editingAppt?.therapistId), [editingAppt?.therapistId, therapists]);
  const editingTreatments = useMemo(() => editingTherapist ? treatments.filter(t => t.category === editingTherapist.category) : treatments, [editingTherapist, treatments]);

  const checkConflicts = (date: string, time: string, therapistId: string, treatmentId: string, room: string, excludeApptId?: string) => {
    const activeAppts = appointments.filter(a => a.date === date && a.time === time && a.status !== 'Cancelled' && a.id !== excludeApptId);
    const tConflict = activeAppts.find(a => a.therapistId === therapistId);
    if (tConflict) return { message: `該治療師已在 ${time} 安排了個案`, existing: tConflict };
    const rConflict = activeAppts.find(a => a.room === room && a.therapistId !== therapistId);
    if (rConflict) return { message: `診間 (${room}) 在 ${time} 已被使用`, existing: rConflict };
    return null;
  };

  const handleSaveAppointment = () => {
    const treatment = treatments.find(t => t.id === newAppt.treatmentId);
    if (!treatment) return;
    const conflict = checkConflicts(newAppt.date, newAppt.time, newAppt.therapistId, newAppt.treatmentId, newAppt.room);
    
    const executeSave = () => {
        const appointment: Appointment = {
            id: Date.now().toString(),
            patientName: newAppt.patientName,
            therapistId: newAppt.therapistId,
            treatmentId: newAppt.treatmentId,
            date: newAppt.date,
            time: newAppt.time,
            status: 'Scheduled',
            priceSnapshot: treatment.patientPrice,
            wageSnapshot: treatment.therapistFee,
            room: newAppt.room,
            notes: newAppt.notes
        };
        onSave([...appointments, appointment], { action: '新增預約', details: `${newAppt.patientName} (${newAppt.date})` });
        setIsAddModalOpen(false);
        setConflictData(null);
    };

    if (conflict) {
        setConflictData({ ...conflict, onForce: executeSave, onCancel: () => setConflictData(null) });
        return;
    }
    executeSave();
  };

  const handleEditSave = () => {
    if (!editingAppt) return;
    onSave(appointments.map(appt => appt.id === editingAppt.id ? editingAppt : appt), { action: '修改預約', details: editingAppt.patientName });
    setIsEditModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const appt = appointments.find(a => a.id === id);
    if (window.confirm(`確定要刪除 ${appt?.patientName} 的預約嗎？`)) {
        onSave(appointments.filter(a => a.id !== id), { action: '刪除預約', details: appt?.patientName || '' });
        return true;
    }
    return false;
  };

  const dailyItems = useMemo(() => {
    const daysAppointments = displayAppointments.filter(a => isSameDay(parseISO(a.date), currentDate)).sort((a, b) => a.time.localeCompare(b.time));
    const processedItems: ScheduleItem[] = [];
    daysAppointments.forEach(appt => processedItems.push({ type: 'single', appointment: appt }));
    return processedItems;
  }, [displayAppointments, currentDate]);

  return (
    <div>
      <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
        <div className="flex items-center space-x-4 bg-white p-2 rounded-2xl shadow-sm border border-stone-100">
          <button onClick={() => setCurrentDate(addDays(currentDate, -1))} className="p-2 hover:bg-stone-100 rounded-xl"><ChevronLeft className="w-5 h-5" /></button>
          <div className="text-lg font-bold w-40 text-center text-stone-700">{format(currentDate, 'MMM do (eee)', { locale: zhTW })}</div>
          <button onClick={() => setCurrentDate(addDays(currentDate, 1))} className="p-2 hover:bg-stone-100 rounded-xl"><ChevronRight className="w-5 h-5" /></button>
        </div>
        <div className="flex items-center space-x-4">
          <select value={filterTherapistId} onChange={e => setFilterTherapistId(e.target.value)} className="bg-white border border-stone-200 px-4 py-2 rounded-xl font-bold">
            <option value="all">所有治療師</option>
            {therapists.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {canEdit && <button onClick={() => setIsAddModalOpen(true)} className="bg-stone-800 text-white p-2 rounded-xl"><Plus /></button>}
        </div>
      </div>

      <div className="space-y-4">
        {dailyItems.length === 0 && <div className="text-center py-20 text-stone-300 font-bold">本日無預約</div>}
        {dailyItems.map((item, idx) => (
          <div key={idx} className="bg-white p-4 rounded-3xl border border-stone-100 shadow-sm flex justify-between items-center group hover:border-cheer-yellow transition-colors">
            <div className="flex items-center space-x-4">
              <div className="text-xl font-black bg-stone-50 p-3 rounded-2xl w-16 text-center">{(item as any).appointment.time}</div>
              <div>
                <div className="font-bold text-lg">{(item as any).appointment.patientName}</div>
                <div className="text-sm text-stone-400 font-medium">{getTherapist((item as any).appointment.therapistId)?.name} • {getTreatment((item as any).appointment.treatmentId)?.name}</div>
              </div>
            </div>
            {canEdit && (
                <button onClick={() => { setEditingAppt((item as any).appointment); setIsEditModalOpen(true); }} className="opacity-0 group-hover:opacity-100 p-2 text-stone-400 hover:text-stone-800 transition-opacity">
                    <Pencil className="w-5 h-5" />
                </button>
            )}
          </div>
        ))}
      </div>

      {/* Edit Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="編輯預約">
         {editingAppt && (
             <div className="space-y-4">
                 <div>
                    <label className="text-xs font-bold text-stone-400 uppercase">個案姓名</label>
                    <input className="w-full bg-stone-50 border-b border-stone-300 p-2 font-bold outline-none" value={editingAppt.patientName} onChange={e => setEditingAppt({...editingAppt, patientName: e.target.value})} />
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                    <select className="bg-stone-50 p-3 rounded-xl outline-none" value={editingAppt.therapistId} onChange={e => setEditingAppt({...editingAppt, therapistId: e.target.value})}>
                        {therapists.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <select className="bg-stone-50 p-3 rounded-xl outline-none" value={editingAppt.treatmentId} onChange={e => setEditingAppt({...editingAppt, treatmentId: e.target.value})}>
                        {editingTreatments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                 </div>
                 <div className="grid grid-cols-3 gap-4">
                    <input type="date" className="bg-stone-50 p-2 rounded-lg font-bold" value={editingAppt.date} onChange={e => setEditingAppt({...editingAppt, date: e.target.value})} />
                    <input type="time" className="bg-stone-50 p-2 rounded-lg font-bold" value={editingAppt.time} onChange={e => setEditingAppt({...editingAppt, time: e.target.value})} />
                    <select className="bg-stone-50 p-2 rounded-lg font-bold" value={editingAppt.room} onChange={e => setEditingAppt({...editingAppt, room: e.target.value})}>
                        {CLINIC_ROOMS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                 </div>
                 <textarea className="w-full bg-stone-50 p-3 rounded-xl outline-none h-24 resize-none" placeholder="備註..." value={editingAppt.notes} onChange={e => setEditingAppt({...editingAppt, notes: e.target.value})} />
                 
                 <div className="flex gap-4 pt-4 border-t">
                    <button onClick={() => { if(handleDelete(editingAppt.id)) setIsEditModalOpen(false); }} className="flex-1 bg-red-50 text-red-500 py-3 rounded-2xl font-bold flex items-center justify-center hover:bg-red-100">
                        <Trash2 className="w-5 h-5 mr-2" /> 刪除
                    </button>
                    <button onClick={handleEditSave} className="flex-[2] bg-stone-800 text-white py-3 rounded-2xl font-bold flex items-center justify-center hover:bg-stone-900 shadow-lg">
                        <Save className="w-5 h-5 mr-2" /> 儲存變更
                    </button>
                 </div>
             </div>
         )}
      </Modal>

      {/* Add Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="新增預約">
          <div className="space-y-4">
              <input className="w-full bg-stone-50 p-3 rounded-xl font-bold outline-none" placeholder="姓名" value={newAppt.patientName} onChange={e => setNewAppt({...newAppt, patientName: e.target.value})} />
              <div className="grid grid-cols-2 gap-4">
                <select className="bg-stone-50 p-3 rounded-xl" value={newAppt.therapistId} onChange={e => setNewAppt({...newAppt, therapistId: e.target.value})}>
                    <option value="">選擇治療師</option>
                    {therapists.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <select className="bg-stone-50 p-3 rounded-xl" value={newAppt.treatmentId} onChange={e => setNewAppt({...newAppt, treatmentId: e.target.value})}>
                    <option value="">選擇療程</option>
                    {filteredTreatments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <button onClick={handleSaveAppointment} className="w-full bg-stone-800 text-white py-4 rounded-2xl font-bold shadow-lg">確認預約</button>
          </div>
      </Modal>

      {conflictData && (
        <Modal isOpen={true} onClose={conflictData.onCancel} title="⚠️ 時段衝突">
            <div className="space-y-4 text-center">
                <div className="bg-red-50 p-4 rounded-xl text-red-700 font-bold">{conflictData.message}</div>
                <div className="flex gap-4">
                    <button onClick={conflictData.onCancel} className="flex-1 py-3 bg-stone-100 rounded-xl font-bold">取消</button>
                    <button onClick={conflictData.onForce} className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold">強制排入</button>
                </div>
            </div>
        </Modal>
      )}
    </div>
  );
};
