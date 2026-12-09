import { apiV1Client } from '@/services/api/ApiV1Client'

export interface KodingComparisonEnrollmentDTO {
    id: string
    status: string | null
    course_id: string | null
    course_name: string | null
    class_session_id: string | null
    class_session_name: string | null
    classroom_name: string | null
    koding_admission_id: string | null
}

export interface KodingComparisonStudentDTO {
    id: string
    name: string
    enrollments: KodingComparisonEnrollmentDTO[]
    /** Orange Apple usernames only; the API never returns passwords. */
    koding_accounts: Array<{ id: string; username: string }>
}

/** Every student the caller may read credentials for, across all classes. */
export class KodingComparisonService {
    static async getStudentCandidates(): Promise<KodingComparisonStudentDTO[]> {
        const response = await apiV1Client.get<KodingComparisonStudentDTO[]>('/koding/comparison-candidates')
        return response.data ?? []
    }
}
