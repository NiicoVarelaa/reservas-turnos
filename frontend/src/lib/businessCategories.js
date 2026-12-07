import {
  Brain,
  Briefcase,
  ClipboardList,
  Dumbbell,
  GraduationCap,
  PawPrint,
  Scale,
  Scissors,
  Smile,
  Sparkles,
  Stethoscope,
} from 'lucide-react'

export const BUSINESS_CATEGORIES = [
  { value: 'odontologia', label: 'Odontología', icon: Smile },
  { value: 'medicina', label: 'Medicina', icon: Stethoscope },
  { value: 'belleza', label: 'Belleza y Estética', icon: Sparkles },
  { value: 'peluqueria', label: 'Peluquería', icon: Scissors },
  { value: 'psicologia', label: 'Psicología', icon: Brain },
  { value: 'veterinaria', label: 'Veterinaria', icon: PawPrint },
  { value: 'fitness', label: 'Fitness y Deporte', icon: Dumbbell },
  { value: 'educacion', label: 'Educación', icon: GraduationCap },
  { value: 'legal', label: 'Legal', icon: Scale },
  { value: 'consultoria', label: 'Consultoría', icon: Briefcase },
  { value: 'general', label: 'Otro', icon: ClipboardList },
]

export function getBusinessCategory(value) {
  return BUSINESS_CATEGORIES.find((category) => category.value === value)
}

export function getBusinessCategoryLabel(value, fallback = 'Otro') {
  return getBusinessCategory(value)?.label || fallback
}
