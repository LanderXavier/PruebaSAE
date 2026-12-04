from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/api/projects", tags=["Proyectos"])


def get_project_or_404(db: Session, project_id: int) -> models.Project:
    project = db.get(models.Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado")
    return project


@router.get("", response_model=list[schemas.ProjectOut])
def list_projects(
    q: str | None = None,
    status_filter: schemas.ProjectStatus | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    query = select(models.Project).order_by(models.Project.start_date.desc())
    if q:
        query = query.where(models.Project.name.ilike(f"%{q}%"))
    if status_filter:
        query = query.where(models.Project.status == status_filter)
    return db.scalars(query).all()


@router.get("/{project_id}", response_model=schemas.ProjectOut)
def get_project(project_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    return get_project_or_404(db, project_id)


@router.post("", response_model=schemas.ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    data: schemas.ProjectCreate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    project = models.Project(**data.model_dump(), created_by=current.id)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.put("/{project_id}", response_model=schemas.ProjectOut)
def update_project(
    project_id: int,
    data: schemas.ProjectUpdate,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    project = get_project_or_404(db, project_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)

    # Las fechas se validan juntas porque puede llegar solo una de las dos
    start = changes.get("start_date", project.start_date)
    end = changes.get("end_date", project.end_date)
    if end < start:
        raise HTTPException(status_code=422, detail="La fecha de finalización no puede ser anterior a la de inicio")

    # TODO: cuando exista el modulo de tareas, impedir "Finalizado" si hay tareas sin terminar (regla 6)
    for field, value in changes.items():
        setattr(project, field, value)

    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    db.delete(get_project_or_404(db, project_id))
    db.commit()
