from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas, services
from app.auth import get_current_user
from app.database import get_db
from app.routers.projects import get_project_or_404

router = APIRouter(prefix="/api", tags=["Tareas"])


def get_task_or_404(db: Session, task_id: int) -> models.Task:
    task = db.get(models.Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarea no encontrada")
    return task


@router.get("/projects/{project_id}/tasks", response_model=list[schemas.TaskOut])
def list_tasks(
    project_id: int,
    q: str | None = None,
    status_filter: schemas.TaskStatus | None = None,
    assignee_id: int | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    get_project_or_404(db, project_id)
    query = select(models.Task).where(models.Task.project_id == project_id)
    if q:
        query = query.where(models.Task.title.ilike(f"%{q}%"))
    if status_filter:
        query = query.where(models.Task.status == status_filter)
    if assignee_id:
        query = query.where(models.Task.assignee_id == assignee_id)
    # Primero las que vencen antes; las que no tienen fecha al final
    query = query.order_by(models.Task.due_date.is_(None), models.Task.due_date, models.Task.id)
    return db.scalars(query).all()


@router.post("/projects/{project_id}/tasks", response_model=schemas.TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(project_id: int, data: schemas.TaskCreate, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    services.ensure_can_manage(db, project_id, current)
    services.validate_task(db, project, data.status, data.assignee_id, data.due_date)
    task = models.Task(**data.model_dump(), project_id=project_id)
    services.normalize_progress(task)
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.get("/tasks/{task_id}", response_model=schemas.TaskOut)
def get_task(task_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    return get_task_or_404(db, task_id)


@router.put("/tasks/{task_id}", response_model=schemas.TaskOut)
def update_task(task_id: int, data: schemas.TaskUpdate, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    task = get_task_or_404(db, task_id)
    services.ensure_can_manage(db, task.project_id, current)
    changes = data.model_dump(exclude_unset=True)
    # Solo la fecha límite se puede vaciar enviando null; el responsable es obligatorio
    changes = {k: v for k, v in changes.items() if v is not None or k == "due_date"}

    # El responsable se valida solo si cambia: el de una tarea antigua puede haber dejado el proyecto
    new_assignee = changes.get("assignee_id") if changes.get("assignee_id") != task.assignee_id else None
    services.validate_task(
        db,
        task.project,
        changes.get("status", task.status),
        new_assignee,
        changes.get("due_date", task.due_date),
    )
    for field, value in changes.items():
        setattr(task, field, value)
    services.normalize_progress(task)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    task = get_task_or_404(db, task_id)
    services.ensure_can_manage(db, task.project_id, current)
    db.delete(task)
    db.commit()
