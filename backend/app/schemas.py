from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

Role = Literal["admin", "usuario"]
ProjectStatus = Literal["Activo", "Finalizado"]
TaskStatus = Literal["Pendiente", "En proceso", "En revisión", "Finalizada"]


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_.]+$")
    full_name: str = Field(min_length=3, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: Role = "usuario"


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=3, max_length=120)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)
    role: Role | None = None
    is_active: bool | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    # Carga de trabajo: solo se envía cuando consulta un administrador
    project_count: int | None = None
    open_task_count: int | None = None


class ProjectBase(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=1)
    start_date: date
    end_date: date


class ProjectCreate(ProjectBase):
    @model_validator(mode="after")
    def check_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("La fecha de finalización no puede ser anterior a la de inicio")
        return self


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, min_length=1)
    start_date: date | None = None
    end_date: date | None = None
    status: ProjectStatus | None = None


class ProjectOut(ProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    created_by: int | None
    created_at: datetime
    updated_at: datetime
    # Promedio del avance de sus tareas (0 si no tiene)
    progress: int = 0
    task_count: int = 0
    open_task_count: int = 0
    member_count: int = 0
    # Si quien consulta puede modificarlo (admin o integrante); la UI oculta lo que no puede usar
    can_edit: bool = False


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str


class MemberAdd(BaseModel):
    user_id: int


class TaskCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(default="", max_length=2000)
    assignee_id: int
    status: TaskStatus = "Pendiente"
    progress: int = Field(default=0, ge=0, le=100)
    due_date: date | None = None


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    assignee_id: int | None = None
    status: TaskStatus | None = None
    progress: int | None = Field(default=None, ge=0, le=100)
    due_date: date | None = None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    title: str
    description: str
    assignee: UserBrief
    status: str
    progress: int
    due_date: date | None
    created_at: datetime
    updated_at: datetime


class ProjectRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class MyTaskOut(TaskOut):
    project: ProjectRef


class ProjectProgress(BaseModel):
    id: int
    name: str
    start_date: date
    end_date: date
    progress: int
    task_count: int


class Dashboard(BaseModel):
    # general: todo el sistema (admin); personal: proyectos donde es integrante y tareas asignadas a él
    scope: Literal["general", "personal"]
    projects_by_status: dict[str, int]
    tasks_by_status: dict[str, int]
    overdue_tasks: int
    overall_progress: int
    active_projects: list[ProjectProgress]
    my_tasks: list[MyTaskOut]
