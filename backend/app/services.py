"""Reglas de negocio de proyectos, integrantes y tareas.

Viven aparte de los routers para poder leerlas y probarlas en un solo lugar.
"""
from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models, schemas

OPEN_TASK_STATUSES = ("Pendiente", "En proceso", "En revisión")


def conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def is_member(db: Session, project_id: int, user_id: int) -> bool:
    return db.get(models.ProjectMember, (project_id, user_id)) is not None


def ensure_can_manage(db: Session, project_id: int, user: models.User):
    """Solo el admin o los integrantes de un proyecto lo modifican (datos, integrantes y tareas); el resto solo consulta."""
    if user.role != "admin" and not is_member(db, project_id, user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo los integrantes del proyecto o un administrador pueden modificarlo",
        )


def open_task_count(db: Session, project_id: int, user_id: int | None = None) -> int:
    query = select(func.count()).select_from(models.Task).where(
        models.Task.project_id == project_id, models.Task.status.in_(OPEN_TASK_STATUSES)
    )
    if user_id is not None:
        query = query.where(models.Task.assignee_id == user_id)
    return db.scalar(query)


def check_can_finish(db: Session, project: models.Project):
    """Regla 6: un proyecto no se finaliza mientras tenga tareas sin completar."""
    pending = open_task_count(db, project.id)
    if pending:
        raise conflict(f"No se puede finalizar: el proyecto tiene {pending} tarea(s) sin completar")


def check_member_can_leave(db: Session, project_id: int, user_id: int):
    pending = open_task_count(db, project_id, user_id)
    if pending:
        raise conflict(f"No se puede quitar: tiene {pending} tarea(s) sin completar en este proyecto. Reasígnalas primero")


def validate_task(db: Session, project: models.Project, task_status: str, assignee_id: int | None, due_date: date | None):
    """Valida una tarea tal como quedaría después de crearla o editarla."""
    if project.status == "Finalizado" and task_status != "Finalizada":
        raise conflict("El proyecto está finalizado: sus tareas solo pueden estar finalizadas")
    if assignee_id is not None and not is_member(db, project.id, assignee_id):
        raise HTTPException(status_code=422, detail="El responsable debe ser integrante del proyecto")
    if due_date and not (project.start_date <= due_date <= project.end_date):
        raise HTTPException(status_code=422, detail="La fecha límite debe estar dentro de las fechas del proyecto")


def normalize_progress(task: models.Task):
    # Una tarea finalizada siempre está al 100 %
    if task.status == "Finalizada":
        task.progress = 100


def progress_by_project(db: Session, project_ids: list[int] | None = None) -> dict[int, dict]:
    """Avance (promedio del avance de sus tareas), total de tareas y tareas abiertas por proyecto."""
    is_open = models.Task.status.in_(OPEN_TASK_STATUSES)
    query = select(
        models.Task.project_id,
        func.avg(models.Task.progress),
        func.count(),
        func.count().filter(is_open),
    ).group_by(models.Task.project_id)
    if project_ids is not None:
        query = query.where(models.Task.project_id.in_(project_ids))
    return {
        pid: {"progress": round(avg or 0), "task_count": count, "open_task_count": open_count}
        for pid, avg, count, open_count in db.execute(query)
    }


def with_progress(db: Session, projects: list[models.Project], user: models.User) -> list[schemas.ProjectOut]:
    ids = [p.id for p in projects]
    mine = set(db.scalars(select(models.ProjectMember.project_id).where(models.ProjectMember.user_id == user.id)))
    stats = progress_by_project(db, ids)
    members = dict(db.execute(
        select(models.ProjectMember.project_id, func.count())
        .where(models.ProjectMember.project_id.in_(ids))
        .group_by(models.ProjectMember.project_id)
    ).all())
    return [
        schemas.ProjectOut.model_validate(p).model_copy(update={
            **stats.get(p.id, {}),
            "member_count": members.get(p.id, 0),
            "can_edit": user.role == "admin" or p.id in mine,
        })
        for p in projects
    ]
