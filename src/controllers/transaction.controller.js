
const transactionModel=require("../models/transaction.model")
const ledgerModel=require("../models/ledger.model")
const emailService=require("../services/email.service")
const accountModel=require("../models/account.model")
const mongoose=require("mongoose")

//create new transaction 
//steps
//validate request
// validate idempotency Key : same payment do baar na ho
//check account status
//derive sender balance from a ledger
//create transaction
//crreate debit ledegr entry
//create credit ledger entry
//mark transaction completed
//commit mongoDB session
//send email notifaiction



async function createTransaction(req,res){

    //step 1
    const  {fromAccount,toAccount,amount,idempotencyKey}=req.body

    if (!fromAccount || !toAccount || !amount || !idempotencyKey){
        return res.status(400).json({
            message:"From account ,toAccount, amount and idempotency key are required"
        })
    }
    const fromUserAccount=await  accountModel.findOne({ _id:fromAccount})
    const toUserAccount=await  accountModel.findOne({ _id:toAccount})
    
    if(!fromUserAccount || !toUserAccount){
        return res.status(404).json({
            message:"Invalid fromAccount or toAccount "
        })
    }

    //step 2
    const isTransactionAlreadyExists=await transactionModel.findOne({
        idempotencyKey:idempotencyKey
    })
    if(isTransactionAlreadyExists){
        if(isTransactionAlreadyExists.status==="COMPLETED"){
            return res.status(200).json({
                message:"Transaction already processed",
                transaction: isTransactionAlreadyExists
            })
        }
        if(isTransactionAlreadyExists.status==="PENDING"){
            return res.status(200).json({
                message:"Transaction is still processing"
            })
        }
        if(isTransactionAlreadyExists.status==="FAILED"){
            return res.status(200).json({
                message:"Transaction processing failed, please retry"
            })
        }
        if(isTransactionAlreadyExists.status==="REVERSED"){
            return res.status(500).json({
                message:"Transaction is reversed please retry"
            })
        }
    }

    //step 3
    if(fromUserAccount.status!=="ACTIVE" || toUserAccount.status!=="ACTIVE"){
        return res.status(400).json({
            message:"Both fromAccount and toAccount must be Active to process transaction"
        })
    }

    //step 4
    //aggregation pipeline
    const balance=await fromUserAccount.getBalance()

    if(balance<amount){
        return res.status(400).json({
            message:`Insufficient balance . Current balance is ${balance}`
        })
    }

    //step 5 :make session for next 4 steps either all or noone done
    //create transaction 

    let transaction;
    try
    {
    const session=await mongoose.startSession()
    session.startTransaction()

    transaction=await transactionModel.create([{
        fromAccount,
        toAccount,
        amount,
        idempotencyKey,
        status:"PENDING"
    }],{session})
    
    const debitLedgerEntry=(await ledgerModel.create([{
        account:fromAccount,
        amount:amount,
        transaction:transaction._id,
        type:"DEBIT",

    }],{session}))[ 0]


    // await (()=>{
    //     return new Promise((resolve)=>setTimeout(resolve,100*1000))
    // })
    const creditLedgerEntry=await ledgerModel.create([{
        account:toAccount,
        amount:amount,
        transaction:transaction._id,
        type:"CREDIT",

    }],{session})

    // transaction.status="COMPLETED"
    // await transaction.save({session})

    await transactionModel.findOneAndUpdate(
        {_id:transaction._id},
        {status:"COMPLETED"},
        {session}
    )

    await session.commitTransaction()
    session.endSession()

    }
    catch(error){
        await transactionModel.findOneAndUpdate(
            {idempotencyKey:idempotencyKey},
            {status:"FAILED"}
        )
        return res.status(500).json({
            message:"Transaction is pending due to some issue",
            error:error.message
        })
    }
    //step10

    await emailService.sendTransactionEmail(req.user.email,req.user.name,amount,toAccount)

    return res.status(201).json({
        message:"Transaction completed Successfully",
        transaction:transaction
    })
}


async function createInitialFundsTransaction(req,res){
    const {toAccount,amount,idempotencyKey}=req.body

    if(!toAccount || !amount || !idempotencyKey){
        return res.status(400).json({
            message:"toAccount, amount and idempotency key are required"
        })
    }

    const toUserAccount=await accountModel.findOne({
        _id:toAccount
    })

    if(!toUserAccount){
        return res.status(400).json({
            message:"Invalid toAcount"
        })
    }

    const fromUserAccount=await accountModel.findOne({
        // systemUser:true,
        user:req.user._id
    })

    if(!fromUserAccount){
        return res.status(400).json({
            message:"System user account not found"
        })
    }

    const session=await mongoose.startSession()
    session.startTransaction()

    const transaction =new transactionModel({
        fromAccount:fromUserAccount._id,
        toAccount,
        amount,
        idempotencyKey,
        status:"PENDING"
    })

    const debitLedgerEntry=await ledgerModel.create([{
        account:fromAccount._id,
        amount:amount,
        transaction:transaction._id,
        type:"DEBIT",

    }],{session})
    const creditLedgerEntry=await ledgerModel.create([{
        account:toAccount,
        amount:amount,
        transaction:transaction._id,
        type:"CREDIT",

    }],{session})

    transaction.status="COMPLETED"
    await transaction.save({session})

    await session.commitTransaction()
    session.endSession()

    return res.status(201).json({
        message:"Initial funds transaction complted successfully",
        transaction:transaction
    })
}
module.exports={
    createTransaction,
    createInitialFundsTransaction
}