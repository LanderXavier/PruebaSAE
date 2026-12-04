from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas, services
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
    current: models.User = Depends(get_current_user),
):
    query = select(models.Project).order_by(models.Project.start_date.desc())
    if q:
        query = query.where(models.Project.name.ilike(f"%{q}%"))
    if status_filter:
        query = query.where(models.Project.status == status_filter)
    return services.with_progress(db, db.scalars(query).all(), current)


@router.get("/{project_id}", response_model=schemas.ProjectOut)
def get_project(project_id: int, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    return services.with_progress(db, [get_project_or_404(db, project_id)], current)[0]


@router.post("", response_model=schemas.ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    data: schemas.ProjectCreate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    project = models.Project(**data.model_dump(), created_by=current.id)
    db.add(project)
    db.flush()
    # Quien crea el proyecto queda como su primer integrante
    db.add(models.ProjectMember(project_id=project.id, user_id=current.id))
    db.commit()
    db.refresh(project)
    return services.with_progress(db, [project], current)[0]


@router.put("/{project_id}", response_model=schemas.ProjectOut)
def update_project(
    project_id: int,
    data: schemas.ProjectUpdate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    project = get_project_or_404(db, project_id)
    services.ensure_can_manage(db, project_id, current)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)

    # Las fechas se validan juntas porque puede llegar solo una de las dos
    start = changes.get("start_date", project.start_date)
    end = changes.get("end_date", project.end_date)
    if end < start:
        raise HTTPException(status_code=422, detail="La fecha de finalización no puede ser anterior a la de inicio")

    if changes.get("status") == "Finalizado" and project.status != "Finalizado":
        services.check_can_finish(db, project)
    for field, value in changes.items():
        setattr(project, field, value)

    db.commit()
    db.refresh(project)
    return services.with_progress(db, [project], current)[0]


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    services.ensure_can_manage(db, project_id, current)
    db.delete(project)
    db.commit()


@router.get("/{project_id}/members", response_model=list[schemas.UserBrief])
def list_members(project_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    get_project_or_404(db, project_id)
    query = (
        select(models.User)
        .join(models.ProjectMember, models.ProjectMember.user_id == models.User.id)
        .where(models.ProjectMember.project_id == project_id)
        .order_by(models.User.full_name)
    )
    return db.scalars(query).all()


@router.post("/{project_id}/members", response_model=schemas.UserBrief, status_code=status.HTTP_201_CREATED)
def add_member(project_id: int, data: schemas.MemberAdd, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    get_project_or_404(db, project_id)
    services.ensure_can_manage(db, project_id, current)
    user = db.get(models.User, data.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado o inactivo")
    if services.is_member(db, project_id, user.id):
        raise services.conflict("El usuario ya es integrante del proyecto")
    db.add(models.ProjectMember(project_id=project_id, user_id=user.id))
    db.commit()
    return user


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(project_id: int, user_id: int, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    services.ensure_can_manage(db, project_id, current)
    member = db.get(models.ProjectMember, (project_id, user_id))
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="El usuario no es integrante del proyecto")
    services.check_member_can_leave(db, project_id, user_id)
    db.delete(member)
    db.commit()
