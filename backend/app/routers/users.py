from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import models, schemas, services
from app.auth import get_current_user, hash_password, require_admin, revoke_all_refresh_tokens
from app.database import get_db

router = APIRouter(prefix="/api/users", tags=["Usuarios"])


def check_unique(db: Session, username: str | None, email: str | None, exclude_id: int | None = None):
    query = select(models.User).where(or_(models.User.username == username, models.User.email == email))
    if exclude_id:
        query = query.where(models.User.id != exclude_id)
    if db.scalar(query):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El usuario o el correo ya están registrados")


@router.get("", response_model=list[schemas.UserOut])
def list_users(q: str | None = None, db: Session = Depends(get_db), current: models.User = Depends(get_current_user)):
    query = select(models.User).order_by(models.User.full_name)
    if q:
        term = f"%{q}%"
        query = query.where(or_(models.User.full_name.ilike(term), models.User.username.ilike(term), models.User.email.ilike(term)))
    users = db.scalars(query).all()
    if current.role != "admin":
        return users

    # Solo el administrador ve en cuántos proyectos está cada uno y cuántas tareas abiertas tiene
    projects = dict(db.execute(
        select(models.ProjectMember.user_id, func.count()).group_by(models.ProjectMember.user_id)
    ).all())
    tasks = dict(db.execute(
        select(models.Task.assignee_id, func.count())
        .where(models.Task.status.in_(services.OPEN_TASK_STATUSES))
        .group_by(models.Task.assignee_id)
    ).all())
    return [
        schemas.UserOut.model_validate(u).model_copy(update={"project_count": projects.get(u.id, 0), "open_task_count": tasks.get(u.id, 0)})
        for u in users
    ]


@router.get("/{user_id}", response_model=schemas.UserOut)
def get_user(user_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return user


@router.post("", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def create_user(data: schemas.UserCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    check_unique(db, data.username, data.email)
    user = models.User(
        username=data.username,
        full_name=data.full_name,
        email=data.email,
        role=data.role,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}", response_model=schemas.UserOut)
def update_user(
    user_id: int,
    data: schemas.UserUpdate,
    db: Session = Depends(get_db),
    current: models.User = Depends(get_current_user),
):
    is_admin = current.role == "admin"
    if not is_admin and current.id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Solo puedes editar tu propio usuario")
    if not is_admin and (data.role is not None or data.is_active is not None):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Solo un administrador puede cambiar el rol o el estado")

    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    if data.email:
        check_unique(db, None, data.email, exclude_id=user_id)

    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "password" in changes:
        user.password_hash = hash_password(changes.pop("password"))
    for field, value in changes.items():
        setattr(user, field, value)

    # Si cambia la contraseña o se desactiva, se cierran sus sesiones abiertas
    if data.password or data.is_active is False:
        revoke_all_refresh_tokens(db, user.id)

    db.commit()
    db.refresh(user)
    return user
