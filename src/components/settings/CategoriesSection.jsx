import { useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { useCategories } from '../../hooks/useCategories.js'
import { deleteCategory, moveItem, saveCategory } from '../../db/queries.js'
import { ALTRO_ID } from '../../db/db.js'
import ReorderButtons from '../ReorderButtons.jsx'
import ItemDetailModal from '../ItemDetailModal.jsx'
import Modal from '../Modal.jsx'
import Section from './Section.jsx'

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444', '#14b8a6', '#64748b', '#eab308', '#06b6d4']
const FIELD = 'bg-slate-900 rounded-xl px-3 py-3 outline-none focus:ring-2 ring-emerald-500'

function CategoryEditor({ category, onClose }) {
  const t = useT()
  const { reload } = useApp()
  const [name, setName] = useState(category?.name || '')
  const [icon, setIcon] = useState(category?.icon || '📦')
  const [color, setColor] = useState(category?.color || '#64748b')

  async function save() {
    await saveCategory({ id: category?.id, name: name.trim(), icon: icon.trim() || '📦', color })
    reload()
    onClose()
  }

  return (
    <Modal title={category?.id ? t('settings.editCategory') : t('settings.addCategory')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <input className={`${FIELD} w-16 text-center text-xl`} value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={2} />
          <input className={`${FIELD} flex-1`} placeholder={t('settings.categoryName')} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((col) => (
            <button
              key={col}
              onClick={() => setColor(col)}
              className={`w-8 h-8 rounded-full ${color === col ? 'ring-2 ring-white' : ''}`}
              style={{ backgroundColor: col }}
              aria-label={col}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 bg-slate-700">{t('common.cancel')}</button>
          <button onClick={save} className="flex-1 rounded-xl py-3 bg-emerald-600 font-semibold">{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function CategoriesSection() {
  const t = useT()
  const { reload, showToast, askConfirm } = useApp()
  const { categories } = useCategories()
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)

  async function move(cat, dir) {
    await moveItem('categories', cat.id, dir)
    reload()
  }
  function editFromDetail() {
    setEditing(detail)
    setDetail(null)
  }
  function cloneFromDetail() {
    const { id, order, ...rest } = detail
    setEditing(rest)
    setDetail(null)
  }
  async function removeFromDetail() {
    if (detail.id === ALTRO_ID) {
      showToast(t('settings.cannotDeleteAltro'))
      return
    }
    if (!(await askConfirm(t('settings.deleteCategoryConfirm'), { confirmLabel: t('common.delete'), danger: true }))) return
    await deleteCategory(detail.id)
    reload()
    showToast(t('toast.removed'))
    setDetail(null)
  }

  return (
    <>
      <Section
        title={t('settings.categories')}
        action={
          <button onClick={() => setEditing('new')} className="text-emerald-400 text-sm">
            + {t('common.add')}
          </button>
        }
      >
        <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800 bg-slate-800/40">
          {categories.map((cat, i) => (
            <li key={cat.id} className="flex items-center gap-2 p-3">
              <ReorderButtons onUp={() => move(cat, 'up')} onDown={() => move(cat, 'down')} isFirst={i === 0} isLast={i === categories.length - 1} />
              <button onClick={() => setDetail(cat)} className="flex-1 flex items-center gap-3 min-w-0 text-left">
                <span className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0" style={{ backgroundColor: cat.color + '33' }}>
                  {cat.icon}
                </span>
                <span className="flex-1 truncate">{cat.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      {editing && <CategoryEditor category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {detail && (
        <ItemDetailModal
          title={t('settings.categoryDetail')}
          icon={detail.icon}
          primary={detail.name || '—'}
          onEdit={editFromDetail}
          onClone={cloneFromDetail}
          onDelete={removeFromDetail}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  )
}
