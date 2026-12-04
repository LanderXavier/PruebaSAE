from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models, schemas, services
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("", response_model=schemas.Dashboard)
def get_dashboard(db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    """El admin ve todos los proyectos y tareas; cada usuario ve sus proyectos y las tareas que tiene asignadas."""
    personal = current.role != "admin"
    project_filter = [models.Project.id.in_(
        select(models.ProjectMember.project_id).where(models.ProjectMember.user_id == current.id)
    )] if personal else []
    task_filter = [models.Task.assignee_id == current.id] if personal else []

    projects_by_status = {"Activo": 0, "Finalizado": 0}
    projects_by_status.update(db.execute(
        select(models.Project.status, func.count()).where(*project_filter).group_by(models.Project.status)
    ).all())

    tasks_by_status = {s: 0 for s in (*services.OPEN_TASK_STATUSES, "Finalizada")}
    tasks_by_status.update(db.execute(
        select(models.Task.status, func.count()).where(*task_filter).group_by(models.Task.status)
    ).all())

    overdue = db.scalar(
        select(func.count()).select_from(models.Task).where(
            *task_filter, models.Task.status.in_(services.OPEN_TASK_STATUSES), models.Task.due_date < date.today()
        )
    )
    overall = db.scalar(select(func.avg(models.Task.progress)).where(*task_filter)) or 0

    active = db.scalars(
        select(models.Project).where(*project_filter, models.Project.status == "Activo").order_by(models.Project.end_date)
    ).all()
    stats = services.progress_by_project(db, [p.id for p in active])
    active_projects = [
        schemas.ProjectProgress(
            id=p.id, name=p.name, start_date=p.start_date, end_date=p.end_date,
            **stats.get(p.id, {"progress": 0, "task_count": 0}),
        )
        for p in active
    ]

    my_tasks = db.scalars(
        select(models.Task)
        .where(models.Task.assignee_id == current.id, models.Task.status.in_(services.OPEN_TASK_STATUSES))
        .order_by(models.Task.due_date.is_(None), models.Task.due_date)
        .limit(10)
    ).all()

    return schemas.Dashboard(
        scope="personal" if personal else "general",
        projects_by_status=projects_by_status,
        tasks_by_status=tasks_by_status,
        overdue_tasks=overdue,
        overall_progress=round(overall),
        active_projects=active_projects,
        my_tasks=my_tasks,
    )
